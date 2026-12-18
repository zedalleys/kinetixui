"use client";

import * as React from "react";
import { KinetixDirectionProvider } from "@kinetixui/ui";
import { PlaygroundSpecimen, type SpecimenState } from "./playground-specimen";

/**
 * The stage: the component under evaluation, alone, in its OWN browsing context.
 *
 * ── Why an iframe, when the site already has an inline preview ─────────────
 *
 * `preview-environment.tsx` offers direction and reports motion, and it documents — correctly — why it
 * offers neither theme nor width:
 *
 *   THEME  `darkMode: ["class"]` matches `.dark` on any ancestor, so a wrapper can take a subtree from
 *          light to dark but cannot take one back. On a dark page a "light" button would do nothing.
 *   WIDTH  without an iframe the demo keeps the real viewport, so narrowing the box changes the room a
 *          component has but does not flip `sm:` / `md:`. The components whose responsive behaviour is
 *          worth evaluating are exactly the ones that would be misrepresented.
 *
 * Both limits are properties of rendering inline, not of the design system, and both dissolve in a
 * separate document: this stage's `<html>` is its own element, so `.dark` can be added AND removed, and
 * the iframe's width IS the viewport the media queries read, so `sm:` and `md:` flip where a real phone
 * would flip them.
 *
 * The inline preview's reasoning included the price — "an iframe per preview is a heavy price on 98
 * static pages". That price is why this is one page rather than a change to all of them. The inline
 * preview is not altered.
 *
 * ── What the stage does to its own document, and why that is not a hack ────
 *
 * It is served by the same route tree as the site, so the root layout gives it the site header, footer
 * and skip link. Those belong to the page that holds a component, not to a specimen of one. Rather than
 * change a layout every page shares, the stage marks its own document (`data-kx-stage`) and injects one
 * style element that hides that chrome INSIDE THIS DOCUMENT ONLY. Nothing outside the iframe can match
 * the attribute, because nothing outside the iframe is this document.
 *
 * The chrome is named, not excluded by position. A first draft hid every direct child of `<body>` except
 * the one holding `#main-content`, which was wrong in a way worth recording: `KinetixDirectionProvider`
 * portals its overlays into a `<div dir>` of its own directly under `<body>`, so that rule would have made
 * every Dialog and Sheet opened in the stage invisible — the two specimens whose whole point is that they
 * portal. Hiding `header`, `footer`, the skip link and the cursor glow by name leaves the portal alone.
 *
 * Theme is applied by writing the class on `<html>` directly, and re-asserted by a MutationObserver.
 * The site's `next-themes` provider also runs in here and will write `system` onto the same element; a
 * stage that set the class once would be overwritten by it a tick later, intermittently, which is the
 * kind of defect that reads as "dark mode is flaky" rather than as a fight between two writers. The
 * observer makes the stage the last writer deterministically. Nothing is written to `localStorage`, so
 * the parent site's own theme choice is untouched.
 */

const STAGE_CSS = `
html[data-kx-stage] header,
html[data-kx-stage] footer,
html[data-kx-stage] .kx-cursor-glow,
html[data-kx-stage] body > a[href="#main-content"] { display: none !important; }
html[data-kx-stage] body > div:has(#main-content) { min-height: 0 !important; }
html[data-kx-stage], html[data-kx-stage] body { background: hsl(var(--background)); }
`;
export function PlaygroundStage({
  slug,
  theme,
  direction,
  state,
}: {
  slug: string;
  theme: "light" | "dark";
  direction: "ltr" | "rtl";
  state: SpecimenState;
}) {
  /**
   * The state comes from the query, every time.
   *
   * There was a message channel here, so a control change would not reload this document. It is gone;
   * `playground-shell.tsx` records why — the handshake telling the panel this stage was listening could
   * not be won in either direction, and a measured wrong answer from a stale frame is a worse price than
   * a reload. The query is now the single source, which is why this component holds no state at all.
   */

  /**
   * `applied` is what makes the stage's markers trustworthy.
   *
   * The markers are server-rendered, so `[data-kx-stage-theme="dark"]` is in the HTML before any of this
   * document's effects have run — before the theme class is on `<html>` and before the style that hides
   * the site chrome exists. A harness waiting on those markers alone reads a stage that has not been set
   * up yet, which is exactly how "stage shows no site header" was recorded as a failure while the rule
   * worked: the header had simply not been hidden yet. `data-kx-stage-applied` appears only after the
   * effect below has done its work, so waiting for it cannot return early.
   */
  const [applied, setApplied] = React.useState(false);

  React.useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-kx-stage", "");

    const style = document.createElement("style");
    style.setAttribute("data-kx-stage-style", "");
    style.textContent = STAGE_CSS;
    document.head.append(style);

    const apply = () => {
      root.classList.toggle("dark", theme === "dark");
      root.style.colorScheme = theme;
      root.setAttribute("dir", direction);
    };
    apply();

    // next-themes writes the same class from the same document; re-assert rather than race it.
    const observer = new MutationObserver(() => {
      const wrong =
        root.classList.contains("dark") !== (theme === "dark") || root.getAttribute("dir") !== direction;
      if (wrong) apply();
    });
    observer.observe(root, { attributes: true, attributeFilter: ["class", "dir", "style"] });
    setApplied(true);

    return () => {
      observer.disconnect();
      style.remove();
      root.removeAttribute("data-kx-stage");
    };
  }, [theme, direction]);

  return (
    <KinetixDirectionProvider dir={direction}>
      {/*
        The stage declares what it is rendering, and that is an instrument, not decoration.

        A harness that waits for `[data-kx-stage-root]` after changing a control can be satisfied by the
        PREVIOUS document: changing a control re-points the iframe's `src`, and until the new document
        commits, the old root is still there with the old theme. Three measurements were recorded wrong
        this way — "stage is dark inside a light page" failed while the feature worked, because the read
        happened against the stale frame. Waiting for `[data-kx-stage-theme="dark"]` cannot be satisfied
        by a document that is still light.
      */}
      <div
        data-kx-stage-root=""
        data-kx-stage-slug={slug}
        data-kx-stage-theme={theme}
        data-kx-stage-dir={direction}
        data-kx-stage-applied={applied ? "" : undefined}
        className="flex min-h-dvh w-full items-center justify-center bg-background p-6 font-sans text-foreground"
      >
        <PlaygroundSpecimen slug={slug} state={state} />
      </div>
    </KinetixDirectionProvider>
  );
}
