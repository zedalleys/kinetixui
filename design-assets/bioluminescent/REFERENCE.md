# Bioluminescent home — reference and provenance

## The decision

The owner approved the bioluminescent direction for the homepage hero and the
footer on **2026-12-22**, against a standalone browser-tested concept. The
reference was revised twice that day; **R04 supersedes R02 and the draft R03**,
and this port is against R04. R01 and R02 are preserved unchanged. It
replaces the OH38WC1 polygon mesh that had been the hero illustration since the
Kinetic Weave rebrand, and it withdraws the two-plate Arabian landscape
engraving from the footer.

The approval is explicitly **an exception to the polygon hero guidance, not a
wholesale brand replacement**. The logo, the type, the token contract, the
navigation, the CTA routes and the platform positioning are untouched by it.

## The approved object

| | |
| --- | --- |
| File | `KinetixUI-Bioluminescent-Hero-R04.html` |
| SHA-256 | `723cddb1cd489ec383f68cacbaaa057a75330b345b7611a2abebdb152f0af4bd` |
| Held at | `/Volumes/ssd-mac/AI/ChatGPT/workspaces/KinetixUI/HERO-BIOLUMINESCENT-R04-20261222/` |
| Receipts | `R04-RUNTIME-RESULTS.json`, `verify-r04.cjs`, `R04-art.png`, three `R04-*-desktop/mobile` screenshots |
| Superseded (R02) | `44ee58d10a7f0444a876d3f4421fce6803b907de26171816a9d4a500293f6e2a` |
| Superseded (R01) | `b9f0bc40d68f660783cd2d7187d579128f608b81ef88ff3aed754ad59b9d893e` |

All eight checksums in R04's `CHECKSUMS.sha256` were verified before the port.
The concept is **a concept**: its copy, its links and its layout are not
canonical, and none of them were carried into the site.

## What was ported, and what was not

**Ported** — the composition and the motion. The scalloped translucent bell
with its recessed underside and folded luminous lip, the asymmetric caustic
highlight, the twenty-eight curved radial canals, four internal gonad arcs,
sixty-two suspended specks, six ruffled oral arms drawn between two depth
layers of filaments, thirty-six independently phased filaments in three layers,
seventy-two drifting plankton, forty-eight marginal rhopalia, the 4.8-second
contraction and its two overlapping drift cycles, and the footer's
forty-two-stratum current field. The rates and the drift path are R04's.

**Not ported** — the colour. R04 writes every value as a literal, twice, chosen
at paint time by a `dark ? a : b` branch. The port reads the colour as CSS
custom properties off the host element (`--kx-bio-*`, declared in
`apps/web/src/app/bioluminescent.css`). Every R04 colour was matched in Lab
against the full token ramp set: fourteen of eighty-eight land within ΔE76 ≤ 4
and are written as `var(--…)`; the other seventy-four are scene literals,
because the ramps are a UI palette and an illustration lit from inside wants
tints between their steps. Minting primitives for them would put decorative
values into the design system that no component may use. The renderer holds no
notion of which theme is current. See the stylesheet's own header.

**Not ported** — the standalone page's copy, headline, links, nav and footer
content. The positioning copy is a separate workstream.

## Divergences from R04, and why

1. **The pause belongs to the hero, and exists only there.** R04's control
   governs both of its canvases because both are in one document. Here the
   footer field is still — R04's is too — so the hero holds the only motion on
   the site, and the control is its own local state rather than a module-level
   store two components negotiate over. On every route but the homepage there
   is no moving decoration and therefore no control, which is the correct
   reading of WCAG 2.2.2 rather than an omission.
2. **The fallback also covers a refused canvas.** R04's no-JS fallback is a
   decorative gradient; this is the same idea, extended to the second way the
   drawing can fail to happen. When scripting is off, *or* when the browser
   will not give a 2D context, a CSS radial wash stands in — the same radial
   the renderer would have drawn — so the hero is a composition rather than an
   empty column.
3. **Suspension draws a still frame.** R04 cancels the loop and leaves the last
   frame. The port repaints deliberately on arriving at stillness, so a
   reduced-motion reader sees a whole illustration standing still rather than
   whatever frame the loop happened to stop on.

## What this replaced, and how to put it back

- **Hero.** `apps/web/src/components/hero-polygon.tsx`, its mesh
  (`hero-mesh.json`, `hero-mesh-source.json`), its generator
  (`scripts/gen-hero-mesh.mjs`) and its styles (`.kx-hero-polygon` in
  `brand-hero.css`) are all still in the tree, unreferenced. Provenance for that
  artwork remains `design-assets/polygon/REFERENCE.md`.
- **Footer.** The engraving was removed from `site-footer.tsx` only. Both
  plates' `.webp` files remain under `apps/web/public/footer/`, and the removed
  markup with its measured notes is in git at `7087e991`.

Reverting either is one import and one element.

## Measured, not assumed

**The footer's wash does not spend its contrast budget.** R04's current field
lightens the footer panel, and the footer's text ratios are computed against
`accent`, so the obvious worry is that a decorative wash under light-on-dark
text quietly erodes them. It was measured rather than guessed: the composited
pixel behind the footer's link and legal text was sampled from a real
screenshot of the production build, with the canvas present and with it
`display: none`, in both themes.

| theme | text | with field | without field |
| --- | --- | --- | --- |
| dark | link | 11.28 | 11.25 |
| dark | legal | 12.14 | 11.82 |
| light | link | 12.64 | 14.06 |
| light | legal | 11.92 | 13.95 |

The largest cost is **2.03**, in the light theme's legal text
(13.95 - 11.92). An earlier version of this paragraph said 1.42, which is the
link row's reduction (14.06 - 12.64) — the larger of the two columns was read
off the wrong row. Independent acceptance caught it as M635-R04-003; the table
itself was correct throughout, and no ratio changes. Every ratio stays far above
the 4.5 AA threshold.

An earlier draft of this port deepened both themes' wash tokens as a
precaution; the measurement does not support that change, so R04's own values
are used.

These four rows are a one-off sample, taken by hand at two positions. They are
no longer the only evidence: `pnpm check:bio-footer-contrast` measures the
composited raster behind 19 text subjects in four theme and viewport groups, and
its minimum is 4.88430. That gate is the one to trust and the one to re-run; this
table is kept because it is what the decision to keep R04's wash values was made
on, and deleting it would delete the reason.

## What the hero costs

Measured on one machine in one session, against two production builds —
this candidate and a matched build of `7087e991`, the main this branch is
based on — with `scripts/bio-hero-performance.mjs`. Numbers from different
machines are not comparable and should not be put beside these.

At 1440×940, DPR 1, over a six-second window of main-thread task time:

| | task | script | layout | recalc |
| --- | --- | --- | --- | --- |
| baseline `7087e991` (polygon hero) | ~290 ms | ~18 ms | ~14.6 ms | ~87 ms |
| this hero, running, before the paint cap | ~1550 ms | ~182 ms | ~4.3 ms | ~26 ms |
| this hero, **paused** | ~135 ms | ~18 ms | ~6.0 ms | ~26 ms |
| this hero, running, **with the paint cap** | ~623 ms | ~80 ms | ~4.4 ms | ~26 ms |

Three things follow, and only the third is about the canvas being slow.

**The page is cheaper than the one it replaces, except for the loop.** Paused,
this hero costs 135 ms where the polygon mesh cost 290 ms — less than half —
and it does less layout and a third of the style recalculation. The polygon
hero was an SVG mesh in the document; this is one element.

**The whole of the delta is the loop, and the whole of the loop is overdraw.**
Hiding the footer's field changed nothing measurable (1561 ms against 1540 ms,
inside the run-to-run spread), which is the static design doing its job.
Replacing `bloom()` with a no-op took the loop from ~1550 ms to ~700 ms: the
five radial glows are about 60% of the cost of the animation.

**Caching the blooms was tried and rejected.** Pre-rendering each one into an
offscreen bitmap and blitting it made the loop ~16% *slower* — ~1800 ms —
because the expense is the alpha composite and not the gradient, and a scaled
`drawImage` of a large alpha bitmap resamples as well as composites. The
hypothesis was wrong and the change was reverted rather than kept for looking
like an optimisation.

**What worked was painting less often.** `FRAME_MS = 40` in
`bioluminescent-canvas.tsx`: time still advances every animation frame, so the
animation's timing is unchanged, but the scene is drawn at most every 40 ms.
That takes the loop from ~1420 ms to ~490 ms per six seconds — roughly 23% of
one core down to 8% — on an artwork whose fastest motion is a 4.8-second bell
contraction, where the largest per-frame change at 40 ms is well under a pixel.
A 12-second recording at desktop and mobile sizes sampled 60 of 60 distinct
frames with no blanking.

Other measurements at the same head:

- **Frame intervals.** 360 samples, p50/p95/max 16.7–16.8 ms, nothing over
  33 ms, at DPR 1 and DPR 3, at 1440 and at 390. This proves no dropped frames
  and nothing about headroom; `cpuOver6s` above is the headroom number.
- **Long tasks.** None, on either build.
- **Layout stability.** CLS 0. The hero's box has an explicit height at every
  width, so the canvas never reserves space it then changes.
- **LCP.** 68–80 ms against the baseline's 84–104 ms.
- **Memory.** 18.4 MB after load against the baseline's 13.6 MB, and unchanged
  after six round trips to `/components` and back, with exactly one hero canvas
  left at the end — so the loop and its observers are being torn down.
- **Device-pixel-ratio cap.** At DPR 3 the hero's backing store is 1391 px for
  a 795 px box (1.75×) and 528 px for a 352 px box (1.5×, the narrow cap).
- **Bundle.** The homepage route's own JS falls from 17 kB to 11.5 kB and first
  load from 493 kB to 492 kB: the renderer is smaller than the mesh it
  replaces. The two posters are static assets at ~120 KB each, fetched only on
  the path where no canvas is drawn.

**What none of this proves.** One machine, one browser engine, no thermal or
battery conditions, no low-power device, no real network. It is a desktop
Chromium measurement and should be described as one.
