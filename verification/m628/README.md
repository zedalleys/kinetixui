# Current-main admission freshness

This extends the deliberately limited M6.27 metadata verifier with an explicit current-main pin and ancestry precondition. It is a local independent preflight, not CI architecture, a status reporter, a workflow change or permission to merge.

```sh
node verification/m628/freshness.test.mjs REPOSITORY BASELINE_INPUT.json RESULT.json
```

The regression uses real current/stale Git commits and clearly labelled synthetic check metadata. Removing the new freshness guard reproduces the old metadata assessor’s acceptance of the stale source; restoring it rejects the case and the current-main baseline still passes. No historical hosted result is fabricated. Pin the main identity from a fresh authoritative read before admission. This ancestry-only helper deliberately does not accept replayed compositions without separately verified mappings, nor replace checked-out merge-tree attribution, meaningful full build execution, skip/failure controls, reviews or deployment authorization.
