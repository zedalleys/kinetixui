# Capability-aware discovery engineering preview — v0

**PROPOSAL, NOT CLAUDE-APPROVED.** This development-only slice is an executable architecture prototype while the exact consumer-facing successor contract remains unavailable. It is not exported from a package, connected to a website/Create Studio consumer, or admitted as a production gate. Production adoption and R4 certification remain on HOLD.

## Boundaries

The existing verified semantic engine is injected unchanged. It alone produces relevant candidates, scores and ordering. `recommend` returns that same array under `related` and separately annotates requested behavior. No query-specific component override, ranking change, synonym edit or frozen benchmark change exists. The canonical manifests remain byte-identical to R3.

The prototype reuses and extends R3's small source-inspected capability sidecar instead of adding fields to canonical manifests. The manifests already describe stable identity, source/platform declarations, recipe/composition guidance and package maturity; they do not declare arbitrary requested behaviors. Purpose and synonym strings are not capability evidence. The new sidecar is not a comprehensive ontology and its field names are provisional pending Claude's contract.

## Input and output

```js
const semantic = search(corpus, {q:'records table', mode:'purpose', limit:20}, index);
const result = recommend(semantic, {
  q:'records table', platform:'React', requirements:['sorting','pagination'],
  mode:'recommend', contractVersion:'p16-r31-capability-preview/v0'
}, validatedPolicy);
// related: unchanged exploratory candidates
// assessments: one row per semantic result, with evidence and limitations
// eligible: only directly supported, source-inspected matches to EVERY requirement
// conditional: results requiring composition, application work or preview caution
// productionAdoptionAuthorized: false (always)
```

For `requirements:['export']`, DataTable and an action Button are conditional, not built-in report generators. For `['automatic-export']`, DataTable is a related result that does not satisfy the requirement. `['sorting','automatic-export']` cannot become direct merely because one requirement matches. SwiftUI source declarations do not inherit React behavior evidence. Unknown version/capability or missing platform is clarification, never direct.

`requirements` is an explicit complete requirement set supplied by the caller. Without one, `interpretCapabilities` offers bounded English/Arabic capability terms for confirmation, not inferred support. It does not claim full natural-language intent understanding, negation parsing or exhaustive detection of unknown requirements. A boolean confirmation alone is not authoritative: the caller must submit the explicit complete requirement array after clarification. Production consumers must define that interaction through Claude's contract. A raw query or partial alias recognition never silently becomes a direct recommendation. Unknown residual intent must be clarified.

## Evidence and maintenance

Each material fact names exact canonical ID, platform, state, composition/consumer requirements and evidence records with source commit/tree, path, SHA-256, anchors, package/version and imported dependencies. `loadPolicy` verifies the actual source before compiling. A source hash means source inspection, not a native runtime/AT test, publication or independently certified product availability. Supported facts are bound to the frozen R3 source; no compatibility across later versions is inferred.

States are `direct`, `consumer`, `composition`, `preview`, `unsupported`, or computed `unknown`. Platforms are explicit per fact; other declared platforms remain unknown, not unsupported. Conditional entries retain exact missing responsibilities or composition IDs. A documented recipe is never a fictional standalone export. The create-account demo contains a fixed four-rule meter; it is a conditional preview alternative to PasswordInput, not a general password policy or identity service.

When adding facts: inspect actual implementation and package exports; cite source; preserve IDs; include EN/AR limitations; distinguish existing UI from application-owned services; verify platforms independently. Unknown facts must stay unknown. Refresh evidence and version the contract before behavior changes. Never promote a related semantic result to eligible on score alone.

## Local verification

From repository root, use the approved specification restored from the existing checksum-verified handoff:

```sh
KINETIX_VERIFIED_SPEC=/absolute/path/to/verified-specification node tools/p16-r31-capability-preview/gate.mjs
```

The gate pins the draft casebook and every required test name, rejects missing/skipped/zero cases, setup failures and changed expected answers. It reports prototype engineering status only. Original A0–A6 must still run separately and remains FAIL35/40,12/13 at this unchanged metadata revision. All50 prior tests and29 prior controls remain applicable.

## Consumer handoff (not implemented)

Documentation search: keep related results visible and label limitations. Catalogue: expose verified capability/platform filters only for known evidence. Create Studio: require the approved capability result before claiming a generated feature; conditional guidance must name the application work and cannot be described as automatic. Future consumers must pin contract/data revisions and preserve stable IDs. Claude owns the final consumer schema, acceptance contract and integration. No production consumer was changed here.
