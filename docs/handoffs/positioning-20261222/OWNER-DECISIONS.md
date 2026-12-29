# Owner decisions

Nothing below has been acted on. Nothing has been pushed, merged, deployed, published, scheduled or posted,
and no review has been requested.

## D1 — The supporting headline and description ship as one paragraph

The brief lists them as two lines. `homepage-truth.test.tsx` enforces exactly one paragraph of 20–45 words
between the `h1` and the primary CTA, a measured guard on the 390×800 mobile fold. They ship as two sentences
in that one paragraph, 31 words combined.

**Recommended:** keep it. The guard protects a real measurement, and the brief's intent — the problem readable
without opening the docs — is met either way.
**Alternative:** split into two blocks, which means changing that guard's contract first and re-measuring the
fold. That is a separate slice.

## D2 — The supporting line conflicts with what the website thread was told

That thread's brief names the supporting line as *"Four platforms, Angular in preview."* The owner's own
message approves *"A shared design foundation for React, SwiftUI, Jetpack Compose and Flutter, with Angular
in preview."* This candidate implements the owner's wording.

They also differ on substance: "Four platforms, Angular in preview" reads as four **plus** Angular, where the
manifest has five platforms of which Angular is one. The derived sentence cannot drift, because it is
rendered from the manifest.

**Recommended:** keep the owner's approved wording. If the shorter line is wanted, it should be derived too,
and "four" needs to be stated as four *catalogue-complete* platforms or it understates the count.

## D3 — The corrected `@kinetixui/angular` description reaches npm only on the next Angular release

`packages/ui-angular/package.json` now carries "preview" and "components and directives", as CLAIMS C2 and A3
require. A description is not functional, so **no changeset was added**: adding one would publish
`@kinetixui/angular` 0.26.4 and, per the known peer-range issue, widen the peer range as a side effect.

**Recommended:** let it ride along on the next Angular release. **Decide otherwise only if** the wrong
description on npm is itself judged urgent, in which case the peer-range question has to be settled first.

## D4 — Which successors to publish, and when

Five text successors and one image are ready. None is scheduled.
**Recommended:** publish the LinkedIn pair first, and hold the X posts until the homepage change is live, so
`POS-X-002-EN` ("we had it wrong on our own homepage") is true at the moment it is read.

## D5 — The rest of the carousel

Only the cover required correction; slides 02–06 verify against the manifest and were left alone.
`LINKEDIN-CAROUSEL.pdf` still embeds the old cover.
**Recommended:** reissue the deck as `POS-CAROUSEL-01` + untouched 02–06. Regenerating all six on the new
positioning is a separate slice, worth doing only if the deck is being reused.

## D6 — Two gaps this slice exposed but did not close

1. **No gate reads package `description` fields.** D3's defect could ship and sit uncorrected.
2. **The marketing-kit build is not reproducible in a worktree** — `pw.mjs` hard-codes a cloud Playwright
   path and `kit-lib.mjs` hard-codes a repository root.

Both are "a check that cannot observe what it guards" — the same class as the homepage guard this slice
fixed. **Recommended:** one small slice each, not folded into this one.

## D7 — Coordination with the two threads that own adjacent files

- **M5.67 (hero and footer artwork).** That thread owns the bioluminescent-jellyfish hero and matching
  footer. This candidate touches **no** artwork: the diff in `apps/web/src/app/page.tsx` is confined to the
  hero's text column, and `globals.css`, `site-footer.tsx` and `site-header.tsx` are untouched. A hero
  component swap and this copy change should compose cleanly; if both land, the text column is the merge
  surface, not the artwork.
- **Website backlog (W1 / #652 / #613 / heading and search fixes).** No file overlap observed, but that
  thread also edits `page.tsx`. This stays a separate local candidate as instructed.

## Standing holds, unchanged

No push, no merge, no deploy, no publish, no scheduling, no posting, no review request, no Vercel or Trello
write. The owner's working tree in the main checkout was left exactly as found, including its uncommitted
changes to `page.tsx`, `globals.css`, `AGENTS.md` and the site chrome. No existing candidate or worktree was
modified. PR #659's Codex-review hold is untouched; this candidate has no PR.
