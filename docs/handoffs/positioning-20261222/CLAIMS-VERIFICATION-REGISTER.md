# Claims verification register

Every public claim this candidate makes, what proves it, and what the proof does **not** extend to.
Evidence sealed at `evidence/marketing-stats-7087e991.txt` (`pnpm marketing:stats` at `origin/main` @ `7087e991`).

## Platform taxonomy

| Platform | Family | Catalogue | Package maturity | Catalogue verification | Distribution |
| --- | --- | --- | --- | --- | --- |
| React | web | 109/109 | stable | beta | published, `@kinetixui/ui` 0.28.0 |
| Angular | web | 80/109 | **preview** | preview | published, `@kinetixui/angular` 0.26.3 |
| SwiftUI | native | 90/109 | stable | experimental | **not published** — source |
| Jetpack Compose | native | 90/109 | stable | experimental | **not published** — source |
| Flutter | native | 90/109 | stable | experimental | **not published** — source |

Catalogue: 109 entries = 108 components + 1 documented recipe (`combobox`). Lifecycle: 97 stable, 12 beta,
0 deprecated. 90 of 109 are on all four complete-catalogue platforms; **19 documented exceptions**. Blocks:
22, on all five platforms.

These are three independent axes (CLAIMS B4) and this candidate never collapses them.

## Claim-by-claim

| Claim as it appears | Proof | What the proof does not prove |
| --- | --- | --- |
| "Stop your web and native apps drifting apart." | Positioning, not a capability claim | — |
| "A shared design foundation for React, SwiftUI, Jetpack Compose and Flutter, with Angular in preview." | Rendered from `platformSentence`, derived from the manifest; `homepage-truth.test.tsx` asserts the page contains it | — |
| "shared design tokens" | One DTCG source compiled by Style Dictionary (CLAIMS A1) | Not that components are generated |
| "platform-specific implementations" | CLAIMS A3; `check:angular-api`; three native CI workflows | Not that any platform is pixel-identical |
| "verifiable component coverage" | `check:platform-source`, `check:block-source`, `check:platform-code`; generated `platform-parity.json` | Source presence, not rendered behaviour |
| Hero taxonomy — **Web:** React and Angular (preview) | `webSentence`, derived from `family` | — |
| Hero taxonomy — **Native:** SwiftUI, Jetpack Compose and Flutter | `nativeSentence`, derived from `family` | — |
| Hero taxonomy — **Distribution:** React and Angular (preview) from npm; SwiftUI, Jetpack Compose and Flutter are source you compile | `installableSentence` / `sourceOnlySentence`, derived from `distribution.published`; confirmed against the live npm registry 2026-12-22 | — |
| Tagline "5 platforms" | `PLATFORMS.length`; `marketing-claims.test.ts` asserts the tagline's only number equals it | Not parity, not five published packages |
| Social copy: "React 109/109 · Angular 80/109 (preview) · SwiftUI 90/109 · Compose 90/109 · Flutter 90/109" | Sealed `marketing:stats` | Coverage, not verification maturity |

## Release state, stated exactly

- npm, read live on 2026-12-22: `@kinetixui/ui` **0.28.0**, `@kinetixui/tokens` **0.28.0**, `@kinetixui/cli`
  **0.28.0**, `@kinetixui/angular` **0.26.3**, `@kinetixui/iot` **0.6.0**. Git tags end at `@kinetixui/ui@0.28.0`.
- **0.28.1 is prepared and unreleased.** `release/notes/0.28.1.json` exists on `main`, with a pending
  `@kinetixui/ui` patch changeset (`chart-adaptive-axis-policy.md`). Nothing in this candidate announces it.
- Six held IoT changesets sit in `.changeset-held/iot/`, so `main` is ahead of npm for `@kinetixui/iot`
  (CLAIMS C4b).
- **Production serves `930f05c2`**, older than `main` (`7087e991`). Every "live today" statement in this
  handoff names which of the two it describes. The defective headline was present on both.

## What this candidate does not verify

- No rendered-behaviour or accessibility *evidence counters* were added. Nothing in `verification.json` changed.
- The before/after capture is Chromium at four widths. It is not a cross-browser or screen-reader result.
- RTL was checked structurally and for overflow at 390px; it is not a full visual RTL review.
- No native platform was built or run in this slice.
