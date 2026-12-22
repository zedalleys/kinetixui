# Independent CI evidence procedure

This local verification prototype is not a workflow, required-check replacement, approval or CI-success reporter. It reads preserved authoritative API records and restored Git identities. Claude owns all workflow delivery.

```sh
node verification/m627/ci-evidence.mjs INPUT.json REPOSITORY RESULT.json
node verification/m627/controls.mjs UNMODIFIED_MAIN_INPUT.json REPOSITORY EVIDENCE_DIRECTORY
```

Input contains `expected` (full head, tree, dependency pins), raw `policy`, raw primary workflow `run`, `job`, `check`, and optional scoped `localBuild`. It rejects unsupported required-check policies, missing ancestry, wrong commit/run/attempt/workflow/app identities, skipped/non-successful checks, missing controlling step populations, and failed local build evidence. The successful baseline in M6.27 uses actual main CI run50493071699 and job155799829433, not an invented green stacked run.

Seven controls deliberately mutate local input records. They are labelled synthetic and are NOT hosted executions. Two separate source-cause controls use the actual UI package build: a broken Carousel import and broken final export, with source restoration and passing build after each. A package build is not the complete CI build job.

A PASS WITH NOTES means only that these recorded evidence conditions hold. Full stacked admission additionally needs an owner-approved conflict-free composition, all dependency identities, current-main snapshot and strict freshness, actual checked-out merge commit/tree attestation, the complete primary CI workflow and applicable specialized gates, existing reviews and release/deployment decisions. Those controlling requirements are not discharged by this local prototype. No synthetic merge checkout attestation is inferred from the Actions head SHA. No production workflow or required-check policy is changed.
