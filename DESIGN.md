---
name: KinetixUI Kinetic Weave brand surfaces
description: A bioluminescent jellyfish in indigo, violet and cyan beside a clear component and theme workflow.
colors:
  brand-indigo: "#6054F4"
  brand-violet: "#A78BFA"
  brand-cyan: "#28C7D9"
  brand-navy: "#17233D"
  brand-cloud: "#F6F7FC"
  brand-canvas: "#0C1229"
  action-light: "#5143DB"
typography:
  display:
    fontFamily: "Space Grotesk, Inter, system-ui, sans-serif"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.035em"
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "1rem"
    lineHeight: "1.5rem"
  label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: "1.25rem"
  index:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: "0.75rem"
    lineHeight: "1rem"
spacing:
  foundation: "8px"
  page-sm: "16px"
  page-md: "24px"
  page-lg: "32px"
  hero-gap: "1.5rem"
  hero-gap-wide: "1.9rem"
---

# Design System: KinetixUI Kinetic Weave brand surfaces

## Overview

**Creative North Star: "Lit from inside."**

One luminous drifting jellyfish carries the brand while plain typography and clear controls carry the task. The visual authority is the owner-approved reference R04; its checksum, what was ported and every divergence are in `design-assets/bioluminescent/REFERENCE.md`. No Arabian motifs belong to it.

This document governs the implemented homepage hero only. Its brand colour names describe that surface's local custom properties, not new library tokens. Library public APIs, semantic token contracts, status colours, component states and Create's generated preview/export semantics remain authoritative in their existing sources.

**It replaces the polygon mesh.** The owner approved R04 on 2026-12-22 as an exception to the polygon hero, not a new brand: the Kinetic Weave colours, logo, type and tokens are unchanged. The mesh's component, data, generator and styles stay in the tree, unused; its design record is in this file's git history and `design-assets/polygon/REFERENCE.md`. The grayscale brief of 2026-11-01 stays superseded (`docs/audits/polygon-refresh/`).

**Key Characteristics:**
- Full-colour brand surfaces: indigo and violet hold the identity, cyan lights the artwork.
- One ambient scene on the whole site, which the reader can pause.
- Self-hosted Space Grotesk, Inter and JetBrains Mono.
- Responsive spacing, wrapping controls, RTL and focus indicators drawn by the controls themselves.

## Colors

### Identity versus action

The identity colours and the accessible interactive colours are separate roles and must stay separate. Electric Indigo `#6054F4` is the identity; the light theme's action colour is `#5143DB` (`indigo.600`), and the dark theme's is `indigo.300`, because Soft Violet as text measured 4.43:1 on `bg-primary/10` over `card` and fails AA as a foreground. The reasoning for each is recorded in the token's own `$description` in `tokens/semantic/color.dark.json`, which is the canonical source; this file does not restate values that generation owns.

### The scene palette

The renderer takes its colours from `--kx-bio-*` custom properties, declared for light and dark in `apps/web/src/app/bioluminescent.css`. Values close to a token step use the token; the rest are scene literals, because the ramps are a UI palette. They are deliberately not tokens.

**The Scope Rule.** Apply hero brand overrides only to the hero. Never propagate them into library token generation or Create preview/export contracts.

## Typography

Display uses self-hosted Space Grotesk with Inter/system fallbacks; body and controls use self-hosted Inter; numbered navigation, metadata and code use JetBrains Mono. Font provenance lives beside the bundled fonts.

The headline is sized against its own column: the copy wrapper establishes an inline-size container so the longest word always fits, including at 320px with 200% text. Supporting hero text caps at `max-w-xl`. These are website roles, not changes to the shared library type scale.

## Layout

Keep the shared 8px foundation. The hero container caps at `max-w-screen-2xl` with side gutters of 16px, 24px from 640px and 32px from 1024px.

Below 64rem the hero is one column: headline and CTAs first, then the artwork under them at `min(100%, 30rem)`, and `min(100%, 22rem)` below 30rem. From 64rem it sits beside the copy.

**The Stage Rule.** On desktop the drawing is larger than the box that lays it out. The figure's height is what the first view can afford; the stage inside it is absolutely positioned and grows to `clamp(20rem, 100svh - 7.5rem, 45rem)`, so a larger jellyfish never moves the fold or the copy. Its size follows the window's height, so check a short laptop window (1224x660) as well as 1440x900.

The artwork ends in its own fade, never at the edge of the screen or the fold, and the centre of its light never falls on the copy. `check:home-systems` measures both, in LTR and RTL, and holds the lede's rendered contrast at AA against whatever is behind it.

## Elevation & Depth

Brand structure uses flat page surfaces and thin borders rather than a decorative shadow layer. Depth belongs to the artwork: its glow is painted inside the canvas and bounded by `check:home-systems`, which fails when too little of the canvas is lit or when the light becomes a wash.

Keyboard focus is explicit and measured, not asserted. See **Components**.

## Shapes

A scalloped translucent bell, ruffled oral arms, fine filaments and drifting plankton, drawn by `apps/web/src/lib/bioluminescent.ts`. The footer's current field uses the same palette with no animal and no motion.

**The Reference Rule.** R04 is the source for the composition and the motion. A change to either needs the owner's approval. The two still posters are rendered from the shipped renderer by `scripts/gen-bio-poster.mjs`, so redraw them when the drawing changes.

## Decorative non-semantic artwork

These rules govern any decorative layer on the site, present or future — an illustration, a mesh, a glow, a
texture, a plate. A layer is decorative when removing it costs the page no information. Such a layer may
be as elaborate as the design wants, provided it never becomes part of the interface:

- It is hidden from accessibility APIs wherever it carries no information: `aria-hidden` and
  `role="presentation"` on the element, or an empty `alt` on an image.
- It does not intercept pointer input. A press, a drag or a touch anywhere over it reaches whatever is
  underneath, or scrolls the page.
- It is not a focus target, and it holds no tab stop.
- Focus indication is drawn by the interactive control, never by the artwork. A control's focus must stay
  visible with the decoration removed, suppressed or failed to load.
- Direction is handled explicitly wherever geometry carries it. A layer whose composition reads
  left-to-right states what it does under RTL rather than inheriting a mirror by accident.
- At 200% text the artwork does not obscure, clip or crowd the content. Text wins the space; the
  decoration yields it.
- Media preserves its intrinsic ratio, or declares an intentional crop and reserves the box that crop
  needs, so nothing shifts when it arrives.
- Its visual weight and contrast stay under the content's. A decoration that makes neighbouring text
  harder to read is too strong, whatever it looks like alone.
- It is never the sole carrier of state or meaning. Anything the artwork expresses is also expressed by
  the text, the control or the markup around it.

The hero, the footer field and the cursor glow under **Components** are the instances of this contract today, each
with its own measurement and negative controls. A new decorative layer earns the same treatment: the rules
above are the floor, not the whole of it.

## Components

- **Hero CTAs:** both are the existing library Button at `size="lg"`, one filled and one Outline. They are part of the composition and are not removed to make room for the artwork.
- **The artwork is decoration** (owner decision, 2026-11-06, carried over to R04). The canvas is `aria-hidden`, takes no pointer input and holds no tab stop, role or name. `scripts/bio-hero-browser.mjs` checks this, and `scripts/bio-hero-negative-controls.mjs` plants each defect and requires the gate to fail.
- **Pause motion:** a real `<button>` with `aria-pressed`, beside the artwork it stops. It is the hero's only control besides the copy's own, it exists because motion lasting over five seconds must be stoppable (WCAG 2.2.2), and it appears only once the scene has painted and there is motion to pause.
- **No canvas:** with scripting off, the scene's code missing or a 2D context refused, a still poster of the same jellyfish stands in over a soft wash, and the scene stops asking for frames.
- **The pointer glow is site-wide, not the hero's.** It is one fixed layer over the viewport (`.kx-cursor-glow`, `components/cursor-glow.tsx`), painted **below** the content wrapper: it tints the page background and whatever is translucent above it, and an opaque surface occludes it. The tint is set by measurement, per theme — `--brand` at 0.045 in light, where the hero's quiet labels start at 4.84:1 and 0.085 would take two of them under AA, and 0.12 in dark, where the worst real pair moves 6.74 → 6.48:1. `scripts/cursor-glow-browser.mjs` measures it on four pages in both themes, and its negative controls fail it at a stronger tint, with the layer over the content, and with the layer scrolling.
- **Forced colours:** the glow, both canvases and the poster are hidden and the hero's box collapses, because a forced palette cannot render translucent depth and none of it carries meaning.

**The Motion Permission Rule.** The hero holds the only moving artwork on the site. The bell contracts over 4.8 seconds while the body drifts slowly. Nothing responds to the pointer.

The scene paints at most every 40 ms, which on a 60 Hz screen is 20 paints a second, and stops when it is paused, off screen or in a hidden tab. `scripts/bio-hero-cadence.mjs` measures the paints.

Reduced motion draws one complete still frame: no loop starts and no pause is offered, because there is nothing to stop.

**The Startup Rule.** Opening the page must not hold a phone's main thread for 50 ms or more in one task (390px wide, CPU slowed four times, on a quiet Mac). On an upright phone at the default text size, a fresh load therefore lays out the token map one frame after the hero, in a box of its exact height. `check:home-startup` fails if the startup stops being split, or if the page moves while it loads; it does not judge the 50 ms itself.

## Do's and Don'ts

### Do:
- Do keep the artwork true to R04 and keep its provenance with the implementation.
- Do keep identity colour and accessible action colour as separate roles.
- Do retain the 8px foundation and let text, controls and navigation reflow.
- Do keep the artwork clear of the copy and inside its own fade, and verify both by measurement.
- Do preserve real component states and Create theme/export behavior.

### Don't:
- Don't introduce Arabian motifs or replacement hero artwork.
- Don't restore the grayscale brand brief or the polygon hero.
- Don't add a second moving scene, or motion to the footer's field.
- Don't give the artwork a tab stop, a role or a pointer response. Its pause is the one control, and it stays.
- Don't raise the cursor glow's tint, or lift it above the content wrapper, without re-running its measurement — the light theme has under half a contrast point of headroom.
- Don't substitute the K logo for the hero artwork, or the artwork for the K logo.
- Don't apply hero brand values as replacements for library semantic tokens.
- Don't advertise future Studio features as implemented.
