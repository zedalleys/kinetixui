# P16-R3 isolated remediation

This child changes only bilingual canonical purpose/term fields and adds nonproduction checks, change receipts and a structured capability-assessment proposal. It does not change component source, production discovery consumers, ranking, normalization or canonical identifiers. No dependency is added.

Run from the repository root:

```sh
node --test tools/p16-r3-remediation/remediation.test.mjs
node tools/p16-r3-remediation/semantic-rules.mjs .
```

The original specification engine and both corpora are external verified inputs, preserved unchanged in the coordinator handoff. All results on these visible benchmarks are regression measurements, not fresh certification. The baseline evaluator and its ranking weights are unchanged. Correcting an unsupported DataTable export synonym can lower its report-export score; do not restore false capability metadata to improve that metric.

`CAPABILITY-BOUNDARIES.json` is a narrow source-inspected React policy for a nonproduction structured requirements experiment. `assessRequirement` does not infer requirements from natural-language queries and is not connected to live search or Create Studio. Unknown behavior/platform evidence fails closed. A published availability claim requires its own source and verification evidence.

Maintenance: check component APIs before editing descriptions; keep English and Arabic semantics equivalent; retain concise task terms rather than query sentences; distinguish caller-owned actions from built-in behavior; record source hashes and before/after wording. Run per-record bilingual/raw-schema validation, fixed-point checks, aggregate A0–A6, relevance benchmarks and mutation controls together. Automated pattern checks are bounded regression guards, not proof of linguistic quality or all possible semantic truth.

Adoption remains BLOCKED pending P16-R4 independent certification and separate owner authorization. The remediation author must not create, see or tune against R4's future held-out corpus. No component/backend maturity, workflow completion or assistive-technology speech acceptance is established by these metadata tests.
