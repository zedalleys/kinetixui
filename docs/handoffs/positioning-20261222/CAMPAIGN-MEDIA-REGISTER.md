# Campaign media register

Source kit: `KINETIXUI-0.28.0-MARKETING-KIT.zip` (108 files), extracted read-only to the session scratchpad.
**No original asset was modified, overwritten or deleted.**

## Successors generated

| Asset | Size | Supersedes | Reason it needed correction |
| --- | --- | --- | --- |
| `POS-CAROUSEL-01` (`.png` + `.html`) | 1080×1350 | `CAROUSEL-01` | Cover headline carried the retired "One design language…" line, and the lede read "hand-written **natively** per platform" — the same web/native conflation as the homepage |

The generator's own legibility and containment audit passed: `ok POS-CAROUSEL-01 1080x1350 min 22px -> 7.9px
at 390`. The original cover was re-rendered unmodified as `CAROUSEL-01-original-reference.png` so the two can
be compared side by side; it is a reference copy, not a replacement.

## Deliberately not regenerated

**Slides 02–06.** Every claim on them was checked against the manifest and holds, including slide 6's "5
implementations, hand-written per platform", which is already correct. The brief asks for new visual
candidates only where existing media require correction, so they were left alone. Reissuing the carousel
means pairing `POS-CAROUSEL-01` with the untouched 02–06, or regenerating the set in a later slice if the
owner wants the whole deck on the new positioning (D5).

`LINKEDIN-CAROUSEL.pdf` in the kit still embeds the old cover. It was not rebuilt; see D5.

## Brand elements preserved

Kinetic Weave mesh, the K mark, the primary violet/teal ramp, the polygon-and-network language, display
typography and spacing, and the version footer all come from the repository's own kit library — the successor
reuses the same `kit-lib` palette, fonts and mesh rather than restating them.

## Build scaffolding

The kit's `source/build/*.mjs` hard-codes a cloud path for Playwright and a repository root that does not
exist in a worktree. A patched copy lived in `.kitbuild/` during the render and **has been removed; it is not
part of the candidate.** Reproducing the render needs those two edits again: point `kit-lib.mjs`'s `ROOT` at
the repository and resolve `playwright` from the worktree in `pw.mjs`. That fragility is worth a small slice
of its own (D6).
