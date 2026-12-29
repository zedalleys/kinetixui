"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { type BioPalette, readPalette, renderCurrents, renderHero } from "@/lib/bioluminescent";

/**
 * The canvas that carries a bioluminescent scene, and the lifecycle that owns it.
 *
 * `lib/bioluminescent.ts` decides what a frame looks like; this decides when
 * one is drawn, which is the half that can leak. A decorative canvas is the
 * easiest thing on a page to leave running in a background tab, to keep
 * painting after its route has gone, or to animate at a reader who asked for no
 * motion — so the suspension conditions are written once here, as one derived
 * boolean, rather than as five scattered early-returns.
 *
 * Motion runs only when ALL of these hold:
 *   - the canvas intersects the viewport
 *   - the document is visible
 *   - `prefers-reduced-motion` is not `reduce`
 *   - `forced-colors` is not `active`
 *   - the reader has not pressed the hero's pause
 *   - the browser actually gave us a 2D context
 * The state is mirrored to `data-running` on the host so a browser gate can
 * read the component's own claim and check it against the pixels, rather than
 * taking either on trust.
 *
 * A refused context is the one condition that never clears. Nothing tells a
 * page that a blocked canvas has been unblocked — there is no event and no
 * media query for it — so the only way to discover a context is to ask for one,
 * and asking on a loop is the defect itself. The scene therefore asks exactly
 * once per mount: after a refusal `refused` latches, every later paint and
 * re-measure returns before touching the element, and the static poster stands
 * in until the next navigation. Recovery within a mount is deliberately NOT
 * implemented, and is not claimed.
 *
 * Suspension is not blanking. Whenever the scene is suspended but still
 * *visible*, one static frame is drawn at the elapsed time it had reached — so
 * a reduced-motion reader, or one who pressed pause, sees the whole
 * illustration standing still rather than an empty box. The two cases where
 * nothing is drawn are the two where nothing can be seen anyway: a hidden
 * document, and forced colors, where the stylesheet hides the canvas outright
 * because a forced palette cannot render translucent depth.
 *
 * Elapsed time is accumulated, not read from the clock: `elapsed` only advances
 * while a frame is actually being drawn, and each step is clamped to 40ms. A
 * tab that was hidden for an hour therefore resumes where it stopped instead of
 * jumping an hour of animation in one frame.
 *
 * Only the hero animates. The footer's field is a `still` scene: R04 settled it
 * that way, and it is the right call for a decoration that appears on every
 * route — it is drawn on mount, on resize and on a theme change, and never
 * requests a frame. `still` scenes are not merely paused: there is no loop to
 * start, which is why `renderCurrents` takes no time argument at all.
 *
 * The device-pixel-ratio cap is 1.75 (1.5 under 480px, following R04). Above it the extra samples are not
 * visible in a soft, gradient-heavy drawing, and the fill cost is quadratic:
 * a 3x phone would be painting 2.9 times the pixels for nothing.
 */

type Scene = "hero" | "currents";

const DPR_CAP = 1.75;
/*
 * The paint interval, in milliseconds.
 *
 * Measured on the production build at 1440x940: the hero loop costs ~1420ms of
 * main-thread task time over six seconds — about 23% of one core — while the
 * same page with the hero paused costs ~135ms, which is LESS than the polygon
 * hero it replaces (~290ms). So the whole of the delta is the loop, and the
 * whole of the loop is overdraw: five radial blooms alone are 60% of it, and
 * the scene fills more than a canvas-worth of alpha-blended pixels per frame.
 *
 * Caching the blooms as bitmaps was tried and rejected — it made the loop ~16%
 * SLOWER, because the cost is the composite and not the gradient, and a scaled
 * `drawImage` of a large alpha bitmap resamples as well as composites.
 *
 * What is left is painting less often. Time still advances every frame, so
 * nothing about the animation's timing changes, only how often it is drawn.
 *
 * This threshold is NOT the cadence, and reading it as one is a mistake this
 * comment used to invite. A 60Hz display presents frames 16.7ms apart: two are
 * 33.4ms, which is below 40 and so skipped, and three are 50.1ms, which is
 * above it. The scene therefore paints every THIRD frame — 50ms, 20 paints a
 * second — and 40 names a budget the quantum never lands on. Measured on the
 * production build at 1440 and 390: 20.0 paints/s, median gap 50.0ms, p95
 * 50.7ms, 100% of gaps exactly three frames.
 *
 * That cadence is kept, on measurement rather than on preference. Motion is
 * continuous at it (40 consecutive 50ms canvas samples, 39 non-zero diffs, no
 * frozen step) and the fastest feature moves ~2.6px per painted frame in the
 * worst case — a filament tip at amp(<=44) * 0.78 = 34.3px/s plus the body's
 * 18.6px/s drift, on soft alpha-blended strokes where 2.6px blends rather than
 * steps. Painting every second frame instead would spend about half the saving
 * again to recover 0.9px on one soft edge.
 *
 * `pnpm check:bio-hero-cadence` pins all of this, so the number and the
 * behaviour cannot drift apart again without a gate failing.
 */
const FRAME_MS = 40;
/** A phone's extra samples buy nothing in a gradient drawing and cost fill rate quadratically. */
const DPR_CAP_NARROW = 1.5;
const NARROW = 480;

/** Which scenes advance with time. The footer's does not. */
const ANIMATED: Record<Scene, boolean> = { hero: true, currents: false };

/** Matches a media query reactively, false until mounted so SSR and the first client render agree. */
function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const media = matchMedia(query);
    const sync = () => setMatches(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [query]);
  return matches;
}

export function BioluminescentCanvas({
  scene,
  className,
  paused = false,
  onUnsupported,
  onPainted,
}: {
  scene: Scene;
  className?: string;
  /** Only meaningful for an animated scene; a still one is already stopped. */
  paused?: boolean;
  /**
   * Called once, if the browser refuses a 2D context. The scene handles its own
   * fallback; this exists for the things OUTSIDE it that only make sense while
   * there is a scene — chiefly the pause, which otherwise offers to stop a
   * static poster. Module-private by intent: `apps/web` composes these two, and
   * nothing is exported from the design system.
   */
  onUnsupported?: () => void;
  /**
   * Called once, when a frame has actually painted. The counterpart of
   * `onUnsupported`: it is what tells the composer that the scene arrived, so a
   * control that only makes sense beside a running scene can wait for it rather
   * than being server-rendered beside a scene that may never come. Module-private
   * for the same reason.
   */
  onPainted?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const palette = useRef<BioPalette | null>(null);
  const size = useRef<[number, number]>([0, 0]);
  const elapsed = useRef(0);
  /*
   * The same fact as `unsupported` below, held where a closure can read it.
   *
   * A refusal is discovered INSIDE `paint`, which runs from a rAF callback that
   * captured its own scope. Setting state there does not change what that
   * already-scheduled callback can see, and setting it to a value it already
   * holds does not even re-render — so a check written against the state alone
   * would let the frame that discovered the refusal, and every frame after it,
   * ask for the context again. The ref is what makes the first refusal the last
   * one; the state is what re-renders the fallback.
   */
  const refused = useRef(false);
  /*
   * Set by the first frame that actually reaches the canvas, and never cleared.
   *
   * This is the positive signal the static poster hangs off, and it is a latch
   * rather than a derived boolean on purpose. Before M5.71 the poster was
   * rendered on `unsupported` or inside `<noscript>`, so it covered a refused
   * context and scripting that never ran — and nothing else. When this chunk
   * failed to load with scripting on, neither held: the reader was left with an
   * unsized 300x150 canvas carrying no ink inside a 795x544 box, no artwork at
   * all, and a server-rendered pause offering to stop it. Measured on the
   * frozen candidate by blocking the one chunk that carries this module.
   *
   * Making the poster the default and withdrawing it only on a frame that
   * painted inverts that: every way the renderer can fail to arrive — chunk
   * unavailable, initialization pending, context refused, a throw inside the
   * first paint — is the absence of this latch, so none of them has to be
   * enumerated or detected. The failure path is the path not taken.
   */
  const painted = useRef(false);
  const [hasPainted, setHasPainted] = useState(false);
  /*
   * Held in a ref, not read from the closure. `paint` is a dependency of the
   * observer effect, so a callback whose identity changes every render would
   * tear down and rebuild the observers on every render — which is the leak
   * this component was written to avoid, reintroduced through its own API.
   */
  const notifyUnsupported = useRef(onUnsupported);
  notifyUnsupported.current = onUnsupported;
  const notifyPainted = useRef(onPainted);
  notifyPainted.current = onPainted;

  const [onScreen, setOnScreen] = useState(false);
  const [documentVisible, setDocumentVisible] = useState(true);
  /**
   * A 2D context the browser would not give us — a blocked canvas, an exhausted
   * GPU process, a privacy extension. The scene then falls back to the same
   * static wash a reader with scripting off gets, instead of a hole in the
   * layout where the artwork should be.
   */
  const [unsupported, setUnsupported] = useState(false);
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const forced = useMediaQuery("(forced-colors: active)");

  const suppressed = !ANIMATED[scene] || reduced || forced || paused;
  /*
   * `unsupported` is a suspension condition like any other, and it is in the
   * derived boolean for the same reason the other five are: the loop is started
   * and cancelled by `running` alone, so a condition that is not in `running`
   * does not stop the loop however faithfully it is reported elsewhere.
   *
   * It was not, and that was the whole of M635-R04-001. `data-running` read
   * `running && !unsupported` — the attribute told the truth while the loop it
   * described carried on, which is the one shape of this bug that a gate
   * reading the attribute cannot see. Reporting stopped is not stopping.
   */
  const running = onScreen && documentVisible && !suppressed && !unsupported;
  /** Visible but not moving: draw the scene once, standing still. */
  const still = onScreen && documentVisible && suppressed && !forced && !unsupported;

  /** Paint one frame at `elapsed`. Shared by the loop, the resize and the theme change. */
  const paint = useCallback(() => {
    if (refused.current) return;
    const element = canvas.current;
    if (!element) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = element.getContext("2d");
    } catch (error) {
      // A throwing getContext and a null return mean the same thing to this component.
      // Spell both, or the throw escapes the effect and takes the host element - and
      // therefore the poster - out of the page.
      console.error("[bioluminescent-canvas] 2D context acquisition failed", error);
      ctx = null;
    }
    if (!ctx) {
      refused.current = true;
      setUnsupported(true);
      notifyUnsupported.current?.();
      return;
    }
    const [w, h] = size.current;
    if (!w || !h) return;
    const resolved = palette.current ?? readPalette(host.current);
    /*
     * A throw from the renderer is a renderer that is not available, and is
     * treated exactly as a refused context: latch, stand the poster up, stop
     * scheduling. Without this the throw escapes a React effect and unmounts
     * the subtree — measured, with the first paint made to throw: the host
     * element itself was gone, so the poster went with it and the hero left a
     * hole in the page. That was the worst of the delivery failures and the
     * only one that destroyed markup rather than leaving it unused.
     */
    try {
      if (scene === "hero") renderHero(ctx, elapsed.current, w, h, resolved);
      else renderCurrents(ctx, w, h, resolved);
    } catch (error) {
      refused.current = true;
      setUnsupported(true);
      notifyUnsupported.current?.();
      // Once, because the latch above makes the first failure the last: a
      // renderer that throws is a defect, and a silent fallback hides it.
      console.error("kinetixui: the bioluminescent scene failed to render", error);
      return;
    }
    // After the render, not before: a throw above leaves the poster standing.
    if (!painted.current) {
      painted.current = true;
      setHasPainted(true);
      notifyPainted.current?.();
    }
  }, [scene]);

  /** Re-measure the backing store for the element's CSS box and the current DPR, then repaint. */
  const measure = useCallback(() => {
    if (refused.current) return;
    const element = canvas.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    const cap = rect.width < NARROW ? DPR_CAP_NARROW : DPR_CAP;
    const ratio = Math.min(typeof devicePixelRatio === "number" ? devicePixelRatio : 1, cap);
    element.width = Math.max(1, Math.round(rect.width * ratio));
    element.height = Math.max(1, Math.round(rect.height * ratio));
    // setTransform rather than scale: this runs again on every resize, and
    // scale() would compound.
    try {
      element.getContext("2d")?.setTransform(ratio, 0, 0, ratio, 0, 0);
    } catch (error) {
      refused.current = true;
      setUnsupported(true);
      notifyUnsupported.current?.();
      console.error("[bioluminescent-canvas] 2D context unavailable during resize", error);
      return;
    }
    size.current = [rect.width, rect.height];
    paint();
  }, [paint]);

  // Palette, size and the observers that feed them. Deliberately one effect:
  // the palette must be read before the first paint, and measure() paints.
  useEffect(() => {
    const themeKey = () => `${document.documentElement.className}|${document.documentElement.style.cssText}`;
    let paletteKey = "";
    const readTheme = () => {
      paletteKey = themeKey();
      palette.current = readPalette(host.current);
    };
    const resize =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            // Observing reports once straight away, for the box that was just measured.
            const rect = canvas.current?.getBoundingClientRect();
            if (rect && (rect.width !== size.current[0] || rect.height !== size.current[1])) measure();
          });

    // The first read and paint get a task of their own. Inside this effect they ran in the same
    // task that hydrates the page, where resolving forty custom properties and drawing the scene
    // held up the first tap. The poster stands until the frame lands, so nothing is missing.
    const first = setTimeout(() => {
      readTheme();
      measure();
      if (canvas.current) resize?.observe(canvas.current);
    }, 0);

    const intersect =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    if (canvas.current) intersect?.observe(canvas.current);
    // No IntersectionObserver: assume on screen rather than never animating.
    if (!intersect) setOnScreen(true);

    const visibility = () => setDocumentVisible(!document.hidden);
    visibility();
    document.addEventListener("visibilitychange", visibility);

    // next-themes swaps a class on <html>; the tokens the palette is built from
    // change with it, so the resolved colours have to be read again. A class
    // change is not a style recalculation this component would otherwise hear
    // about, which is why it is observed rather than inferred.
    const theme =
      typeof MutationObserver === "undefined"
        ? null
        : new MutationObserver(() => {
            // next-themes writes the class back on mount even when it has not changed. Before the
            // first read there is nothing to refresh, and an unchanged theme resolves the same.
            if (!paletteKey || themeKey() === paletteKey) return;
            readTheme();
            paint();
          });
    theme?.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style"] });

    return () => {
      clearTimeout(first);
      resize?.disconnect();
      intersect?.disconnect();
      theme?.disconnect();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [measure, paint]);

  // The loop. One rAF chain, started and cancelled by `running` alone.
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    let last = 0;
    let drawn = 0;
    const step = (now: number) => {
      frame = requestAnimationFrame(step);
      if (last) elapsed.current += Math.min(40, now - last) / 1000;
      last = now;
      // Time advances every frame; a frame is PAINTED at FRAME_MS. See the
      // note on FRAME_MS: this scene's cost is overdraw, and the only lever
      // that moves it without touching the artwork is painting less often.
      if (now - drawn < FRAME_MS) return;
      drawn = now;
      paint();
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [running, paint]);

  // The still frame. Separate from the loop so that arriving at stillness —
  // by pausing, by a preference change, by scrolling back into view — always
  // leaves a complete picture rather than whatever the last loop frame was.
  // This is also what draws the footer's field, which never has a loop.
  useEffect(() => {
    if (still) paint();
  }, [still, paint]);

  return (
    <div
      ref={host}
      className={className}
      data-scene={scene}
      data-running={running}
      data-painted={hasPainted}
    >
      {/* Decoration: hidden from assistive technology, no tab stop, and no
          pointer target — a drag or a touch here scrolls the page. */}
      <canvas ref={canvas} aria-hidden="true" className="kx-bio-canvas" hidden={unsupported} />
      {/* The static artwork, in the server markup unconditionally and withdrawn
          by `data-painted` once a frame has landed. It is not behind a condition
          because every condition that could gate it is itself delivered by the
          code that may not arrive — which is what left a hole in the layout when
          this module's chunk failed to load. One element now covers scripting
          off, a chunk that never came, initialization still pending and a
          refused context, and the <noscript> copy it replaces is gone with the
          duplicate it created. */}
      <div aria-hidden="true" className="kx-bio-fallback" />
    </div>
  );
}

/**
 * The hero's pause.
 *
 * It is a real `<button>` with `aria-pressed`, so it is reachable by Tab,
 * operable by Space and Enter, and its state is announced. Under reduced motion
 * or forced colors there is nothing for it to stop — the scene is already
 * still — so it is not rendered at all rather than rendered inert: a disabled
 * control that can never be enabled is noise in the tab order.
 *
 * It is presentational on purpose. There is exactly one moving scene on the
 * site, so the state it toggles belongs to that scene's own host, not to a
 * module-level store that two components would have to negotiate over.
 */
export function SceneMotionControl({
  paused,
  onToggle,
  className,
}: {
  paused: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const forced = useMediaQuery("(forced-colors: active)");

  if (reduced || forced) return null;

  return (
    <button
      type="button"
      data-scene-motion-control
      aria-pressed={paused}
      onClick={onToggle}
      className={`kx-bio-motion ${className ?? ""}`}
    >
      {paused ? "Play motion" : "Pause motion"}
    </button>
  );
}
