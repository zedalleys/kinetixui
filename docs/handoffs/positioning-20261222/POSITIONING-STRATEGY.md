# KinetixUI positioning — strategy

**Date:** 2026-12-22 · **Branch:** `claude/m567-positioning-refresh` · **Base:** `origin/main` @ `7087e991`

## 1. What changed, and why

The homepage led with an architecture count — *"One design language. Five native implementations."* — and the
count was wrong. A reader on X challenged it, noting Angular is in preview, and recommended leading with the
problem instead. Both halves of that feedback held up against the repository.

Two separate findings, kept separate:

1. **A factual defect.** Three implementations are native. `components.manifest.json` records React and
   Angular as `family: "web"`; `marketing:stats` prints `(web)` beside both; `project-stats.ts`'s own doc
   comment says so. The headline was live in production and on `main`.
2. **A positioning problem.** A platform count answers a question a first-time visitor has not asked yet. It
   describes the architecture before the reason the architecture exists.

The approved direction fixes both: the problem goes in the headline, the platform list moves to the supporting
sentence where Angular's preview state can travel with it, and both are derived from the manifest rather than
typed.

## 2. The shipped positioning

| Slot | Copy |
| --- | --- |
| Headline | **Stop your web and native apps drifting apart.** |
| Supporting headline | A shared design foundation for React, SwiftUI, Jetpack Compose and Flutter, with Angular in preview. |
| Supporting description | Keep design decisions consistent across platforms through shared design tokens, platform-specific implementations and verifiable component coverage. |
| Value proposition | Shared design tokens. Platform-specific implementations. Verifiable coverage. |
| Primary CTA | Explore components |
| Secondary CTA | View platform coverage |

**One deviation from the literal brief.** The supporting headline and the supporting description ship as two
sentences inside one paragraph, not two blocks. `homepage-truth.test.tsx` enforces exactly one paragraph of
20–45 words between the `h1` and the primary CTA — a measured constraint protecting the 390×800 mobile fold.
Splitting them would have meant weakening that guard. Combined the two sentences are 31 words, inside the
existing rule, and the measured CTA position at 390px moved from y=380 to y=404, well above the fold. If the
owner prefers two visually distinct blocks, that is a change to the guard's contract and should be decided
first (see `OWNER-DECISIONS.md`, D1).

## 3. Why the headline is not "five platforms"

Counting platforms is a *proof* claim, not a *problem* claim. It belongs where the proof is: on
`/docs/platforms`, which the secondary CTA now names directly, and in the taxonomy block under the hero. The
value proposition line keeps the three-part architecture promise above the fold without asking the visitor to
hold a number.

The platform count is retained in `siteConfig.tagline` — `marketing-claims.test.ts` asserts that the tagline's
only number equals `PLATFORMS.length`, and a tagline with no digits fails that guard. It reads:
*"Stop your web and native apps drifting apart. 5 platforms. Claims you can check."*

## 4. What this positioning does not claim

- Not parity. The taxonomy block and `/docs/platforms` publish fractions, not ticks.
- Not one source for all components. Tokens are generated; components are written per platform.
- Not five native implementations. Two are web.
- Not five published packages. Three are source you compile.
- Nothing about 0.28.1, which is prepared on `main` and unreleased.
