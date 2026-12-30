# Phase E — before and after

Captured with Playwright 1.64.0 / Chromium 156 against `next dev` on `http://localhost:3077`, in the same
worktree, before and after the change. The measurements are in `evidence/before/` and `evidence/after/`. The 22
screenshots are not in this repository; they are kept privately and `EVIDENCE-IMAGES-SHA256.txt` identifies them.

## Positioning comparison

| | Before (production `930f05c2` and `main` `7087e991`) | After (this candidate) |
| --- | --- | --- |
| `h1` | One design language. Five native implementations. | Stop your web and native apps drifting apart. |
| Lead paragraph | "5 implementations: React, SwiftUI, Jetpack Compose and Flutter, with Angular in preview." | "A shared design foundation for React, SwiftUI, Jetpack Compose and Flutter, with Angular in preview. Keep design decisions consistent across platforms through shared design tokens, platform-specific implementations and verifiable component coverage." |
| Below the CTAs | a repeated static platform line | value proposition + Web / Native / Distribution taxonomy |
| Secondary CTA | See what each platform covers | View platform coverage |
| `<title>` | KinetixUI — Cross-platform design system infrastructure | unchanged |
| `og:title` | KinetixUI — One design language. 5 platforms. Claims you can check. | KinetixUI — Stop your web and native apps drifting apart. 5 platforms. Claims you can check. |
| meta description | "...components are implemented **natively** per platform..." | "...components are implemented per platform in that platform's idiom — React (beta), Angular (preview), SwiftUI, Jetpack Compose and Flutter..." |

## Measurements

| viewport | h1 px before → after | primary CTA top | secondary CTA top | horizontal overflow |
| --- | --- | --- | --- | --- |
| light 320 | 31.68 → 31.68 | 468 → 483 | 524 → 539 | 0 → 0 |
| light 390 | 34 → 34 | 380 → 404 | 436 → 460 | 0 → 0 |
| light 768 | 60 → 60 | 478 → 472 | 477 → 471 | 0 → 0 |
| light 1440 | 60 → 60 | 510 → 566 | 509 → 565 | 0 → 0 |
| dark 320 | 31.68 → 31.68 | 468 → 483 | 524 → 539 | 0 → 0 |
| dark 390 | 34 → 34 | 380 → 404 | 436 → 460 | 0 → 0 |
| dark 768 | 60 → 60 | 478 → 472 | 477 → 471 | 0 → 0 |
| dark 1440 | 60 → 60 | 510 → 566 | 509 → 565 | 0 → 0 |

- **Responsive type.** The hero's fluid scale is unchanged; the longer headline wraps to three lines at 320
  and 390 and two at 1440 without changing its computed size.
- **Mobile fold.** Both CTAs stay above 800px at 390 (404 and 460). The 56px shift comes from the lead
  paragraph carrying the full supporting description.
- **Overflow.** `scrollWidth - clientWidth = 0` at every width, both themes, and in RTL. The headline's accent
  span is `white-space: nowrap`, so this was the specific risk; it does not overflow at 320.

## Keyboard

18 tab stops before and after — the new `<dl>` adds none, which is correct for non-interactive content. Order:
skip link → brand → search → GitHub → theme → 8 nav links → **Explore components** → **View platform
coverage** → two hero controls → Installation. Every stop except the last renders the design system's own
focus ring (2px transparent outline + box-shadow, the shape landed in #671); the final inline "Installation"
link falls back to the UA outline, which predates this change.

## RTL and reduced motion

- RTL at 390px: `dir="rtl"`, layout mirrors, the taxonomy `<dl>` mirrors with it, overflow 0.
- `prefers-reduced-motion: reduce` at 1440: `h1` opacity 1 and lead opacity 1 — the final state is reached,
  not skipped past. Identical before and after.

## Guards

| Check | Result |
| --- | --- |
| `vitest run` on the four copy guards | 4 files / 138 tests passed |
| **Negative control** — retired headline restored, guards re-run | **2 failed as designed**: `the page calls 5 implementations native; the manifest has 3: expected 5 to be 3`, plus hero hierarchy. `page.tsx` restored from backup immediately; no sabotage is committed |
| `pnpm check:home-systems` | ok — tabs, type floor, headline, map layers, overlays, tour, hero decoration, structure; hero first view above the fold at 1440/1366/1280/1024, LTR and RTL |
| `apps/web` typecheck (`tsc --noEmit`) | clean |
| `pnpm run lint` (apps/web) | 0 errors. 4 warnings, all pre-existing — confirmed by linting the `HEAD` copy of the same files, which produces the same warnings |
| Full `apps/web` suite | 140 files / 2838 tests passed |

The first full-suite run showed 20 files failing to **load** (`Cannot find module '@kinetixui/iot/functions'`)
with 0 test failures. That was a missing `@kinetixui/iot` dist in this fresh worktree, not a regression;
building the package cleared it.

A later full run showed 2 timeouts in `src/lib/verification-guardrails.test.ts` — a file this change does not
touch, whose tests shell out to node subprocesses. It took 33s under full-suite parallelism (140 workers) and
9.65s on its own, where all 45 tests pass. Load-induced flake, not a regression, and worth noting as a
separate observation about that file's 5s timeout.
