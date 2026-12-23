# Phase A — messaging audit

Every row was checked against the repository at `origin/main` @ `7087e991`, the npm registry on 2026-12-22,
and the live production HTML (`curl https://kinetixui.com/`, HTTP 200). Production serves an older deployment
(`930f05c2`) than `main`; where a claim differs between them, the row says which.

## Defects found and fixed in this candidate

| # | Surface | Defect | Evidence | Fixed |
| --- | --- | --- | --- | --- |
| A1 | Homepage `h1` | "One design language. **Five native implementations.**" — three are native | `platformDefinitions[].family`; `marketing:stats` prints `(web)` for React and Angular; live in production *and* on `main` | Yes — new headline |
| A2 | `homepage-truth.test.tsx` | The guard asserted `not.toMatch(/four native implementations/i)` — the pre-Angular count. Raising the count to five silenced it | The test passed on every CI run while the page said five | Yes — the rule now derives the native count from the manifest |
| A3 | `homepage-truth.test.tsx` | `expect(text()).toContain("4")` — a bare "4" occurs throughout the page; the assertion could not fail | Still passing after the count became five | Yes — replaced with `toContain(platformSentence)` |
| A4 | `siteConfig.description` | "Components are **native per platform**" — same conflation, on the search and OG snippet | `apps/web/src/lib/site.ts` | Yes |
| A5 | `route-seo.ts` `"/"` | "components are implemented **natively** per platform" over all five; used `longAll`, a flat list that drops Angular's preview state | `apps/web/src/lib/route-seo.ts` | Yes — now `platformSentence`, which carries maturity |
| A6 | `README.md` | "See one interface, **four native implementations**" (React counted as native); `home.png` alt text quoted the retired hero; intro said "implemented natively per platform" | `README.md` | Yes — three corrections |
| A7 | `marketing/MESSAGING.md` §E, §6 | Stale by two generations: recorded the current hero as *"Copy a component, own the code"* | §E, §6 table | Yes |
| A8 | `marketing/MESSAGING.md` §4 | "Currently 8 documented exceptions" — the manifest has 19 | `marketing:stats` | Yes |
| A9 | `marketing/MESSAGING.md` §L | Social bio: "components native per platform" | §L | Yes |
| A10 | `@kinetixui/angular` npm description | Omitted "preview", which CLAIMS C2 requires to travel with every Angular claim; said "standalone components" where CLAIMS A3 records components **and directives** | `packages/ui-angular/package.json`; C2; A3 | Yes — see `OWNER-DECISIONS.md` D3 for when it reaches npm |
| A11 | Marketing kit cover (0.28.0) | Lede read "hand-written **natively** per platform" | `kit-028/source/CAROUSEL-01.html` | Successor only; the original asset is untouched |

## Checked and found correct

| Surface | Finding |
| --- | --- |
| `/docs/platforms` | Fractions, not ticks; Angular's preview state present; derived from the manifest |
| Component catalogue | 109 entries = 108 components + 1 documented recipe (`combobox`); counts derived, not typed |
| Getting-started docs | Install commands exist only for published packages; the three native ones are described as source |
| Carousel slides 02–06 (0.28.0 kit) | No native conflation; slide 6 reads "5 implementations, hand-written per platform". Every claim verified against the manifest — **not regenerated**, per the brief |
| `LINKEDIN-EN.md` / `LINKEDIN-AR.md` / `SOCIAL-X.md` (0.28.0 kit) | Claims verified; superseded for positioning only, originals preserved |
| npm descriptions for `ui`, `tokens`, `cli`, `iot` | Accurate as written |

## Out-of-scope findings — recorded, not fixed

| # | Finding | Why it was left |
| --- | --- | --- |
| O1 | `marketing-claims.test.ts`'s `COPY.homepage` is raw source **including comments**, so a phrase rule can be satisfied by a comment quoting retired copy | Partly fixed: the tagline rule now reads flattened rendered markup, with a test proving a comment-only match no longer satisfies it. The other phrase rules in that file still read raw source |
| O2 | No gate reads package `description` fields, so A10 could ship and sit uncorrected | A new guard is a separate slice |
| O3 | React key warning from `ImplementationExplorer` in the browser console | Confirmed pre-existing at `HEAD` by re-rendering the unmodified `page.tsx` against the same dev server; unrelated to this change |
| O4 | React `reducedMotion` evidence is 8/109 and `visual` 0/109; SwiftUI `interaction` and `accessibility` are 0/90 | Verification debt, not copy. No public claim in this candidate depends on them |
