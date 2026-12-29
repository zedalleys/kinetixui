/**
 * The bioluminescent scene — the homepage hero's drifting jellyfish, and the
 * still current field that closes the page in the footer.
 *
 * This module is the drawing, and nothing else: no React, no DOM beyond the
 * `CanvasRenderingContext2D` it is handed, no timers and no lifecycle. The
 * component that owns the canvas (`components/bioluminescent-canvas.tsx`)
 * decides *when* a frame is drawn; this file decides only what one looks like.
 * Keeping the two apart is what lets the browser gate call `renderHero` at a
 * fixed `t` and compare two deterministic frames, and what lets the same
 * drawing be re-struck after a theme change without restarting a loop.
 *
 * ── Provenance ───────────────────────────────────────────────────────────────
 *
 * The composition is ported from the owner-approved R04 reference,
 * `KinetixUI-Bioluminescent-Hero-R04.html`, sha256
 * 723cddb1cd489ec383f68cacbaaa057a75330b345b7611a2abebdb152f0af4bd, verified
 * against its `CHECKSUMS.sha256` before the port. R04 supersedes the R02
 * concept this file was first written against; both are preserved, and
 * `design-assets/bioluminescent/REFERENCE.md` records which is current.
 *
 * What is ported: the geometry and the motion. The scalloped bell with its
 * recessed underside and folded luminous lip, the asymmetric caustic highlight,
 * the 28 curved radial canals, four internal gonad arcs, six ruffled oral arms
 * in front of and behind the bell, 36 independently phased filaments in three
 * depth layers, 72 drifting plankton, 48 rim beads, and the 4.8-second
 * contraction with its two overlapping drift cycles.
 *
 * What is NOT ported: the colour. R04 writes every value as a literal pair and
 * picks one at paint time with a `dark ? a : b` branch. Here every colour is a
 * CSS custom property read off the host element (`--kx-bio-*`, declared in
 * `app/bioluminescent.css`), so the artwork re-tints with the theme rather than
 * shipping a second copy of itself, and this file holds no notion of which
 * theme is current. R04's alphas are the same in both themes, so — unlike the
 * R02 port — there is no per-theme ink scalar; the one value that genuinely
 * differs, the rim bloom's opacity, is a property of its own.
 *
 * ── Determinism ──────────────────────────────────────────────────────────────
 *
 * `seed()` is R04's hash, not `Math.random`: the plankton, the filaments and
 * the internal specks are pure functions of their index, so the same `t` always
 * draws the same frame. The browser gate depends on that — "the drawing
 * changed" is only evidence of motion if the drawing would otherwise have been
 * identical.
 */

export type BioColorKey =
  | "auraCore"
  | "auraMid"
  | "aura2Core"
  | "aura2Mid"
  | "mote"
  | "strandViolet"
  | "strandBlue"
  | "strandCyan"
  | "armHi"
  | "armMid"
  | "armLo"
  | "armEdge"
  | "under0"
  | "under1"
  | "under2"
  | "glass0"
  | "glass1"
  | "glass2"
  | "glass3"
  | "glass4"
  | "core0a"
  | "core0b"
  | "core1a"
  | "core1b"
  | "core2a"
  | "core2b"
  | "canal"
  | "organ"
  | "speck"
  | "rim"
  | "hiA"
  | "hiB"
  | "ring0"
  | "ring1"
  | "ring2"
  | "ring3"
  | "glow"
  | "bead"
  | "washA"
  | "washB"
  | "wash2A"
  | "wash2B"
  | "currentA"
  | "currentB";

export type BioPalette = {
  /** Each entry is a bare HSL triplet as a token ships it; alpha is applied at use. */
  color: Record<BioColorKey, string>;
  /** The rim bloom's opacity. The one value R04 genuinely varies by theme. */
  glowAlpha: number;
};

const COLOR_KEYS: BioColorKey[] = [
  "auraCore", "auraMid", "aura2Core", "aura2Mid", "mote",
  "strandViolet", "strandBlue", "strandCyan",
  "armHi", "armMid", "armLo", "armEdge",
  "under0", "under1", "under2",
  "glass0", "glass1", "glass2", "glass3", "glass4",
  "core0a", "core0b", "core1a", "core1b", "core2a", "core2b",
  "canal", "organ", "speck", "rim", "hiA", "hiB",
  "ring0", "ring1", "ring2", "ring3", "glow", "bead",
  "washA", "washB", "wash2A", "wash2B", "currentA", "currentB",
];

/** `--kx-bio-aura-core` from `auraCore`, `--kx-bio-aura2-core` from `aura2Core`. */
const customProperty = (key: BioColorKey) => `--kx-bio-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

/**
 * The dark values, written out, for the one case where `getComputedStyle` gives
 * nothing: a stylesheet that has not applied, or a test environment with no
 * CSSOM. A canvas drawn before styles resolve is then the right picture rather
 * than a blank one. Dark, because the canvas is not painted until the component
 * mounts, by which point the theme class is already on `<html>`.
 */
const FALLBACK_COLORS: Record<BioColorKey, string> = {
  auraCore: "240 68% 57%", auraMid: "223 52% 44%", aura2Core: "193 84% 47%", aura2Mid: "209 78% 40%",
  mote: "201 100% 80%",
  strandViolet: "268 100% 79%", strandBlue: "214 100% 72%", strandCyan: "187 92% 70%",
  armHi: "249 100% 90%", armMid: "244 90% 73%", armLo: "203 72% 63%", armEdge: "205 100% 85%",
  under0: "255 63% 61%", under1: "233 49% 40%", under2: "192 88% 72%",
  glass0: "204 100% 95%", glass1: "214 100% 78%", glass2: "237 73% 64%", glass3: "253 55% 58%", glass4: "187 89% 69%",
  core0a: "193 100% 96%", core0b: "210 100% 80%", core1a: "262 90% 66%", core1b: "241 86% 65%",
  core2a: "184 92% 63%", core2b: "216 86% 66%", canal: "209 100% 87%", organ: "275 100% 80%",
  speck: "202 100% 92%", rim: "205 100% 84%", hiA: "190 100% 94%", hiB: "210 100% 84%",
  ring0: "217 100% 70%", ring1: "190 100% 89%", ring2: "265 100% 76%", ring3: "199 85% 70%",
  glow: "197 100% 72%", bead: "197 100% 94%",
  washA: "215 64% 50%", washB: "254 52% 50%", wash2A: "242 49% 51%", wash2B: "205 65% 39%",
  currentA: "234 83% 72%", currentB: "193 85% 66%",
};

/**
 * Resolve the scene's palette from an element's computed style.
 *
 * Called on mount, on every theme change and on resize — never per frame.
 * Reading forty-odd custom properties forces style resolution, which is cheap
 * once and wasteful sixty times a second.
 */
export function readPalette(el: Element | null): BioPalette {
  if (!el || typeof getComputedStyle !== "function") return { color: FALLBACK_COLORS, glowAlpha: 0.74 };
  const style = getComputedStyle(el);
  const color = {} as Record<BioColorKey, string>;
  for (const key of COLOR_KEYS) {
    color[key] = style.getPropertyValue(customProperty(key)).trim() || FALLBACK_COLORS[key];
  }
  const glowAlpha = Number.parseFloat(style.getPropertyValue("--kx-bio-glow-alpha"));
  return { color, glowAlpha: Number.isFinite(glowAlpha) ? glowAlpha : 0.74 };
}

const TAU = Math.PI * 2;

/** R04's hash. Deterministic by index, so the scene is stable frame to frame and run to run. */
const seed = (n: number) => {
  const x = Math.sin(n * 127.1 + 71.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * The composition's own coordinate space, in which every constant below is
 * written. The scene is scaled to whatever box it is given rather than
 * re-laid-out for it, so the proportions survive a phone and a 2560 display
 * alike. 620 x 730 is R04's.
 */
const SCENE = { w: 620, h: 730 } as const;

/** 72 plankton, 36 filaments: generated once at module load, never per frame. */
const PLANKTON = Array.from({ length: 72 }, (_, i) => ({
  x: (seed(i + 12) - 0.5) * 630,
  y: (seed(i + 240) - 0.5) * 650,
  r: 0.4 + seed(i + 400) * 1.7,
  a: 0.08 + seed(i + 530) * 0.22,
  s: seed(i + 660) * TAU,
}));

/**
 * `layer` is depth, and it is what stops the curtain reading as one flat hatch:
 * layer 0 attaches to the *far* side of the bell's rim and is drawn behind the
 * oral arms, thinner and fainter; layers 1 and 2 attach to the near side and
 * are drawn in front.
 */
const FILAMENTS = Array.from({ length: 36 }, (_, i) => ({
  u: (i / 35 - 0.5) * 1.82,
  len: 142 + seed(i + 91) * 222,
  amp: 15 + seed(i + 37) * 29,
  phase: seed(i + 90) * TAU,
  layer: i % 3,
  hue: (i % 7 === 0 ? "strandViolet" : i % 3 === 0 ? "strandBlue" : "strandCyan") as BioColorKey,
  width: 0.45 + seed(i + 63) * 0.8,
}));

/** `hsl(245 88% 64% / 0.42)` — CSS Color 4 slash syntax, which every target browser accepts on a canvas. */
const hsla = (triplet: string, alpha: number) => `hsl(${triplet} / ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;

/** A soft radial bloom. R04's `light()`: three stops, filled over its own bounding square. */
function bloom(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  inner: string,
  mid: string,
): void {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(0.35, mid);
  gradient.addColorStop(1, "transparent");
  ctx.fillStyle = gradient;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

const dot = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) => {
  ctx.beginPath();
  ctx.ellipse(x, y, r, r, 0, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
};

const strokeWith = (ctx: CanvasRenderingContext2D, style: string | CanvasGradient, width: number) => {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.stroke();
};

/**
 * Draw one frame of the hero's jellyfish, at time `t` seconds.
 *
 * `w`/`h` are CSS pixels; the caller has already applied the device-pixel-ratio
 * transform, so nothing here knows about DPR. The context is left as it was
 * found: every `save` has its `restore`, and `shadowBlur` returns to 0.
 */
export function renderHero(
  ctx: CanvasRenderingContext2D,
  t: number,
  w: number,
  h: number,
  palette: BioPalette,
): void {
  ctx.clearRect(0, 0, w, h);
  if (!w || !h) return;
  const c = palette.color;
  const viewportTransform = ctx.getTransform();

  ctx.save();
  ctx.translate(w * 0.51, h * 0.32);
  ctx.scale(Math.min(w / SCENE.w, h / SCENE.h), Math.min(w / SCENE.w, h / SCENE.h));

  /*
   * The contraction, and why it is not a sine.
   *
   * A sine spends as long expanding as contracting, which reads as a bob. A
   * real bell snaps closed and relaxes open, so the raised cosine is pushed
   * through `^1.7`: the animal is near its resting volume most of the cycle and
   * passes quickly through the squeeze. 4.8 seconds, long enough that the eye
   * does not find the loop.
   */
  const beat = (1 - Math.cos((t * TAU) / 4.8)) / 2;
  const contract = Math.pow(beat, 1.7);

  // Two drift cycles per axis on incommensurate periods, so the path never
  // visibly repeats and the animal never returns to exactly where it began.
  const dx = 26 * Math.sin(t * 0.32) + 10 * Math.sin(t * 0.71);
  const dy = 17 * Math.sin(t * 0.48) + 8 * Math.sin(t * 1.31);

  const rx = 170 - 14 * contract;
  const ry = 141 + 13 * contract;
  const rim = 43 + 8 * contract;
  const depth = 32 - 4 * contract;

  ctx.translate(dx, dy);
  ctx.rotate(-0.16 + 0.065 * Math.sin(t * 0.44));

  // The water the animal is lit inside: two blooms, one cool and high, one
  // warmer and low, so the volume has a direction rather than being a halo.
  bloom(ctx, -40, -55, 290, hsla(c.auraCore, 0.23), hsla(c.auraMid, 0.095));
  bloom(ctx, 90, 102, 240, hsla(c.aura2Core, 0.13), hsla(c.aura2Mid, 0.055));

  // The water glow extends beyond the drawing surface, especially in the short
  // mobile box. Fade that backdrop into the page rather than exposing a hard
  // rectangular edge. Apply this BEFORE the animal and plankton are drawn:
  // their silhouette, filaments and motion remain completely unmasked.
  ctx.save();
  ctx.setTransform(viewportTransform);
  ctx.globalCompositeOperation = "destination-in";
  const verticalFade = ctx.createLinearGradient(0, 0, 0, h);
  verticalFade.addColorStop(0, "transparent");
  verticalFade.addColorStop(0.16, "#000");
  verticalFade.addColorStop(0.84, "#000");
  verticalFade.addColorStop(1, "transparent");
  ctx.fillStyle = verticalFade;
  ctx.fillRect(0, 0, w, h);
  const horizontalFade = ctx.createLinearGradient(0, 0, w, 0);
  horizontalFade.addColorStop(0, "transparent");
  horizontalFade.addColorStop(0.12, "#000");
  horizontalFade.addColorStop(0.88, "#000");
  horizontalFade.addColorStop(1, "transparent");
  ctx.fillStyle = horizontalFade;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  for (const p of PLANKTON) {
    dot(
      ctx,
      p.x + 9 * Math.sin(t * 0.12 + p.s),
      p.y + 13 * Math.sin(t * 0.18 + p.s * 2),
      p.r,
      hsla(c.mote, p.a * (0.8 + 0.2 * Math.sin(t * 0.45 + p.s))),
    );
  }

  /**
   * A point on the bell's margin. The `sin(a*8)` term is the scallop — eight
   * lobes, deepening as the bell contracts, which is what makes the rim read as
   * a folded lip rather than as a drawn ellipse.
   */
  const rimPoint = (a: number): [number, number] => [
    Math.cos(a) * rx,
    rim + Math.sin(a) * depth + 2.8 * Math.sin(a * 8 - 0.4) * (0.6 + contract * 0.4),
  ];

  /** The bell's silhouette: two asymmetric béziers over, the scalloped margin back. */
  const shell = () => {
    ctx.beginPath();
    ctx.moveTo(-rx, rim);
    ctx.bezierCurveTo(-rx * 1.03, -ry * 0.18, -rx * 0.72, -ry * 0.98, -rx * 0.12, -ry);
    ctx.bezierCurveTo(rx * 0.51, -ry * 1.08, rx * 1.01, -ry * 0.32, rx, rim);
    for (let i = 0; i <= 64; i++) {
      const [x, y] = rimPoint((i * Math.PI) / 64);
      ctx.lineTo(x, y);
    }
    ctx.closePath();
  };

  const filament = (q: (typeof FILAMENTS)[number]) => {
    const startX = q.u * rx;
    // Layer 0 attaches on the far side of the margin, the rest on the near side.
    const startY = rim + depth * Math.sqrt(Math.max(0, 1 - q.u * q.u)) * (q.layer === 0 ? -0.7 : 0.72);
    // Two waves: a long one that grows faster than linearly with distance, and
    // a short one that only matters near the tip. A filament is stiff where it
    // attaches and loose where it trails.
    const flex = (s: number) =>
      Math.sin(s * 5.4 - t * 0.78 + q.phase) * q.amp * Math.pow(s, 1.1) +
      Math.sin(s * 12.4 - t * 0.51 + q.phase) * 7 * s * s;

    ctx.beginPath();
    for (let k = 0; k <= 48; k++) {
      const s = k / 48;
      // `- dx * 0.72 * s` is the drag: the tips lag the body's drift, which is
      // what makes the animal look like it is moving through water rather than
      // being slid across the canvas.
      const x = startX + flex(s) - dx * 0.72 * s + q.u * 24 * s;
      const y = startY + q.len * s * (1 - 0.08 * contract) + Math.sin(s * 3 + q.phase) * 5 * s;
      if (k) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    const g = ctx.createLinearGradient(0, startY, 0, startY + q.len);
    g.addColorStop(0, hsla(c[q.hue], q.layer === 0 ? 0.28 : 0.65));
    g.addColorStop(0.38, hsla(c[q.hue], q.layer === 0 ? 0.2 : 0.46));
    g.addColorStop(0.78, hsla(c[q.hue], 0.17));
    g.addColorStop(1, hsla(c[q.hue], 0));
    strokeWith(ctx, g, q.width * (q.layer === 0 ? 0.75 : 1.05));
  };

  // Far filaments, then the arms, then near filaments: the depth order is the
  // whole reason the curtain reads as a volume.
  for (const q of FILAMENTS) if (q.layer === 0) filament(q);

  // Six ruffled oral arms — tapered translucent ribbons, each on its own phase.
  for (let j = 0; j < 6; j++) {
    const side = (j - 2.5) * 24;
    const len = 186 + seed(j + 71) * 85;
    const phase = j * 1.38;
    const points = Array.from({ length: 68 }, (_, k) => {
      const s = k / 67;
      const y = rim - 3 + len * s * (1 - contract * 0.055);
      const x = side + Math.sin(s * 5.7 - t * 0.68 + phase) * 31 * s + Math.sin(s * 17 - t * 0.62 + phase) * 8 * s - dx * 0.5 * s;
      // Widest in the middle, tapering to nothing, with a high-frequency ruffle
      // along the edge.
      const width = (5 + 21 * Math.sin(Math.PI * s)) * (1 - s * 0.88) * (1 + 0.32 * Math.sin(s * 25 - phase));
      return [x, y, width] as const;
    });

    ctx.beginPath();
    points.forEach(([x, y, b], k) => (k ? ctx.lineTo(x - b * 0.55, y) : ctx.moveTo(x - b * 0.55, y)));
    for (let k = points.length - 1; k >= 0; k--) {
      const [x, y, b] = points[k];
      ctx.lineTo(x + b * 0.55, y);
    }
    ctx.closePath();
    const g = ctx.createLinearGradient(0, rim, 0, rim + len);
    g.addColorStop(0, hsla(c.armHi, 0.63));
    g.addColorStop(0.3, hsla(c.armMid, 0.44));
    g.addColorStop(0.63, hsla(c.armLo, 0.23));
    g.addColorStop(1, "transparent");
    ctx.fillStyle = g;
    ctx.fill();

    ctx.beginPath();
    points.forEach(([x, y, b], k) => (k ? ctx.lineTo(x + b * 0.55, y) : ctx.moveTo(x + b * 0.55, y)));
    strokeWith(ctx, hsla(c.armEdge, 0.34), 0.8);
  }

  for (const q of FILAMENTS) if (q.layer !== 0) filament(q);

  // The recessed underside, seen through the open margin.
  ctx.beginPath();
  ctx.ellipse(0, rim, rx, depth, 0, 0, TAU);
  const inner = ctx.createRadialGradient(-28, rim - 5, 1, 0, rim, rx);
  inner.addColorStop(0, hsla(c.under0, 0.46));
  inner.addColorStop(0.6, hsla(c.under1, 0.22));
  inner.addColorStop(1, hsla(c.under2, 0.4));
  ctx.fillStyle = inner;
  ctx.fill();

  // The glass: five stops across the diagonal, pale at the lit shoulder and
  // turning through indigo to aqua at the far margin.
  shell();
  const glass = ctx.createLinearGradient(-110, -ry, 85, rim + depth);
  glass.addColorStop(0, hsla(c.glass0, 0.83));
  glass.addColorStop(0.21, hsla(c.glass1, 0.53));
  glass.addColorStop(0.47, hsla(c.glass2, 0.29));
  glass.addColorStop(0.76, hsla(c.glass3, 0.19));
  glass.addColorStop(1, hsla(c.glass4, 0.34));
  ctx.fillStyle = glass;
  ctx.fill();

  // Everything from here to the matching restore is clipped to the bell, so the
  // internal light and structure cannot leak past the silhouette.
  ctx.save();
  shell();
  ctx.clip();

  bloom(ctx, -67, -80, 133, hsla(c.core0a, 0.62), hsla(c.core0b, 0.28));
  bloom(ctx, 79, -2, 135, hsla(c.core1a, 0.37), hsla(c.core1b, 0.16));
  bloom(ctx, 12, rim + 5, 116, hsla(c.core2a, 0.28), hsla(c.core2b, 0.12));

  // 28 radial canals. They follow the bell's curvature rather than radiating
  // rigidly from the apex, and the ones nearest the centre are brightest.
  for (let i = 0; i < 28; i++) {
    const u = (i / 27 - 0.5) * 1.94;
    const x = u * rx;
    const y = rim + depth * Math.sqrt(Math.max(0, 1 - u * u)) * 0.72;
    ctx.beginPath();
    ctx.moveTo(u * 19, -ry + 14);
    ctx.bezierCurveTo(x * 0.18, -ry * 0.9, x * 0.82, -ry * 0.31, x, y);
    strokeWith(ctx, hsla(c.canal, 0.075 + 0.095 * (1 - Math.abs(u))), 0.55 + (i % 4 === 0 ? 0.4 : 0));
  }

  // Four gonad arcs, the one structure that reads as unmistakably internal.
  for (let j = 0; j < 4; j++) {
    const a = (j * Math.PI) / 2 + 0.25;
    ctx.beginPath();
    ctx.ellipse(32 * Math.cos(a), -18 + 23 * Math.sin(a), 21, 32, a, 0, TAU);
    strokeWith(ctx, hsla(c.organ, 0.4), 1.4);
  }

  // Fine suspended specks inside the bell: what stops the glass reading as flat.
  for (let i = 0; i < 62; i++) {
    const r = 0.38 + seed(i + 1100) * 0.9;
    dot(
      ctx,
      (seed(i + 830) - 0.5) * 294,
      -ry + seed(i + 970) * (ry + rim + depth),
      r,
      hsla(c.speck, 0.075 + seed(i + 1230) * 0.15),
    );
  }
  ctx.restore();

  shell();
  strokeWith(ctx, hsla(c.rim, 0.64), 1.25);

  // The caustic: a highlight along only the illuminated shoulder, fading out
  // before it reaches the far side. A full outline would read as a sticker.
  ctx.beginPath();
  ctx.moveTo(-rx * 0.91, rim * 0.23);
  ctx.bezierCurveTo(-rx * 1.01, -ry * 0.38, -rx * 0.55, -ry * 0.97, -rx * 0.12, -ry + 5);
  ctx.bezierCurveTo(rx * 0.21, -ry * 1.02, rx * 0.58, -ry * 0.82, rx * 0.71, -ry * 0.5);
  const highlight = ctx.createLinearGradient(-rx, -ry, rx, rim);
  highlight.addColorStop(0, hsla(c.hiA, 0.84));
  highlight.addColorStop(0.55, hsla(c.hiB, 0.5));
  highlight.addColorStop(1, "transparent");
  strokeWith(ctx, highlight, 2.4);

  // The margin, twice: a wide blurred pass for the bloom, then a fine sharp one
  // for the edge itself. Two passes rather than one wide stroke with a shadow,
  // because a shadow under a 1.8px line is a halo and not a glow.
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    for (let i = 0; i <= 128; i++) {
      const [x, y] = rimPoint((i / 128) * TAU);
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    }
    ctx.closePath();
    const ring = ctx.createLinearGradient(-rx, rim, rx, rim);
    ring.addColorStop(0, hsla(c.ring0, pass ? 0.7 : 0.15));
    ring.addColorStop(0.43, hsla(c.ring1, pass ? 0.95 : 0.18));
    ring.addColorStop(0.78, hsla(c.ring2, pass ? 0.82 : 0.15));
    ring.addColorStop(1, hsla(c.ring3, pass ? 0.65 : 0.12));
    ctx.shadowColor = hsla(c.glow, palette.glowAlpha);
    ctx.shadowBlur = pass ? 0 : 18;
    strokeWith(ctx, ring, pass ? 1.8 : 10);
    ctx.shadowBlur = 0;
  }

  // 48 rhopalia on the margin, breathing slightly out of phase around it.
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * TAU;
    const [x, y] = rimPoint(a);
    const r = i % 4 === 0 ? 1.65 : 0.8;
    dot(ctx, x, y, r, hsla(c.bead, 0.48 + 0.24 * Math.sin(t * 0.82 + a * 3)));
  }

  ctx.restore();
}

/**
 * Draw the footer's current field. Still, deliberately, and that is a decision
 * rather than an omission.
 *
 * The footer is on every route and the hero is on one. A second animated canvas
 * would put perpetual motion under every page of the site for decoration that
 * is meant to be the quiet end of it — and it would mean the page's only
 * mechanism to stop motion had to live somewhere it has no business being.
 * R04 settled this the same way: its footer field is static. So the field is
 * drawn once, and again only when the box or the theme changes.
 *
 * Taking no `t` is what makes that a guarantee rather than an intention: there
 * is no time to advance, so no loop can meaningfully drive it.
 */
export function renderCurrents(ctx: CanvasRenderingContext2D, w: number, h: number, palette: BioPalette): void {
  ctx.clearRect(0, 0, w, h);
  if (!w || !h) return;
  const c = palette.color;

  bloom(ctx, w * 0.73, h * 1.25, w * 0.63, hsla(c.washA, 0.38), hsla(c.washB, 0.12));
  bloom(ctx, w * 0.12, h * 1.12, w * 0.42, hsla(c.wash2A, 0.2), hsla(c.wash2B, 0.07));

  // 42 strata, each two low-frequency waves out of phase with its neighbour,
  // and each fading to nothing at both edges so the field has no ends.
  for (let i = 0; i < 42; i++) {
    ctx.beginPath();
    for (let k = 0; k <= 90; k++) {
      const s = k / 90;
      const y = h * (0.58 + i * 0.012) + Math.sin(s * 5.1 + i * 0.086) * h * 0.13 + Math.cos(s * 2.8 + i * 0.14) * h * 0.1;
      if (k) ctx.lineTo(w * s, y);
      else ctx.moveTo(w * s, y);
    }
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0, "transparent");
    g.addColorStop(0.24, hsla(c.currentA, 0.045));
    g.addColorStop(0.7, hsla(c.currentB, 0.065 + (i % 5) * 0.007));
    g.addColorStop(1, "transparent");
    strokeWith(ctx, g, i % 9 === 0 ? 1.4 : 0.7);
  }
}

export const BIO_SCENE = SCENE;
