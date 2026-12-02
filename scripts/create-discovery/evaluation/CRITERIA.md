# Business-purpose query evaluation — criteria, frozen before the vocabulary exists

**This file and `queries.json` are committed BEFORE a single line of purpose text is written.**
That order is the whole point. A vocabulary measured by a query set written afterwards measures
nothing: the author has already seen the answer and will write the words that produce it. So the
queries, their expected answers and the pass rule are fixed first, the baseline is recorded against
the engine as it stands, and the vocabulary is then written without reopening this file.

Frozen at `main` = `6b1c990e82606edcbd0f782ed4cdc5d26abdaa72`, ancestry
`89a10caed6f0d9df3055fb25ef8a1a9dc084d434` (M5.52 Track C).

## What is being measured

M5.52 Track C established that the search engine is sound and the *metadata* cannot answer a
business-purpose question: `device monitoring`, `telemetry`, `inventory` and `gradebook` all returned
zero against the whole corpus. The question here is narrower and answerable: **does an additive
purpose vocabulary let a product team find the right catalogue entry by describing what they are
building, in English and in Arabic?**

## The query set

48 queries: 24 intents, each written once in English and once in Arabic. The intents come from the
five M5.53 fixture applications (healthcare appointments, e-commerce storefront, education dashboard,
agriculture monitoring, enterprise administration) and from the registered domains in
`docs/business-capabilities.json`. They are the words a designer or product engineer types, not
component names — a query that names a component tests nothing.

The Arabic half is a translation of the same intent, not a transliteration of the English words. It
exists to measure whether Arabic reaches the same entries, because an Arabic-speaking team is a real
audience for this library and a vocabulary that only works in English is half a vocabulary.

## Expected answers are pinned now

Each query in `queries.json` names the catalogue entries that should surface, chosen from the
catalogue as it stands today and recorded before any purpose text is written. `mustInclude` entries
are the ones a correct answer has to reach; `mayInclude` entries are defensible but not required.

Pinning them first is what makes this a test rather than a demonstration. It also means a wrong
pin is a finding: if an entry I expected turns out not to serve the intent, that is recorded as a
criteria defect in the report and **this file is not edited to match the outcome**.

## Per-query verdict

- `answered` — every `mustInclude` entry is in the result set, and the top-ranked result is one of
  `mustInclude` or `mayInclude`.
- `partial` — at least one `mustInclude` entry surfaced, but not all, or the top result is outside
  both lists.
- `empty` — zero results.
- `wrong` — results exist and none of them is in either list.

A query answered only by unbuilt proposals counts as `empty`: a product team cannot build with a
proposal, and M5.52 already measured that `appointment` returns two proposals and nothing installable.

## Pass rule for the milestone

Track C passes when, over the 48 queries:

1. `answered` ≥ 40 of 48, and
2. `empty` = 0, and
3. `wrong` = 0, and
4. the English and Arabic halves differ by at most 2 verdicts — parity, not a translated afterthought,
   and
5. the baseline recorded below is strictly worse on every one of those measures.

Criterion 5 exists because a pass has to be attributable. If the baseline already passed, the
vocabulary earned nothing.

## What a pass does NOT mean

- It does not mean the canonical metadata changed. The vocabulary is an additive file in
  `scripts/create-discovery/vocabulary/`, owned by this track. Codex owns
  `components.manifest.json`, `blocks.manifest.json` and `docs/business-capabilities.json`, and
  none of them is touched.
- It does not mean an industry page can be activated, or that a capability row gained evidence.
- It does not mean the entries are verified on any platform. Verification state comes from
  `verification.json` and the vocabulary does not write to it.

## Rules of conduct for this evaluation

1. No query may be added, removed or reworded after the baseline commit.
2. No `mustInclude` or `mayInclude` list may be edited after the baseline commit.
3. The pass rule above may not be relaxed. If the vocabulary cannot reach it, the report says so.
4. Purpose text may not be written *at* a query. The vocabulary is authored per catalogue entry from
   what the entry is for; the queries are run afterwards. Writing `gradebook` into a component's
   synonyms because query 11 asks for it is the failure this whole ordering exists to prevent, and
   the negative control for it is: delete the vocabulary's synonym lists entirely and re-run — if the
   purpose sentences alone carry most of the result, the sentences are doing the work.

## Baseline, measured before the vocabulary was written

Recorded by `evaluate.mjs` against this tree's engine and corpus with no purpose vocabulary:
`scripts/create-discovery/evaluation/baseline/baseline.json`.

| | answered | partial | empty | wrong |
|---|---|---|---|---|
| English (24) | 0 | 0 | 24 | 0 |
| Arabic (24) | 0 | 6 | 0 | 18 |
| **all 48** | **0** | **6** | **24** | **18** |

Two separate failures, not one:

- **English returns nothing.** `keywordMatch` requires every query token to land on some field, and a
  purpose query carries words no catalogue entry contains. 24 of 24 are empty.
- **Arabic matches everything.** `tokenize` splits on `[^a-z0-9]+`, so an Arabic query yields an empty
  token list, `keywordMatch` returns "matched, score 0" for every entity, and all 226 come back ranked
  by availability — `block:account-security` first by name order. The engine does not report that it
  understood none of the query. That is the more serious of the two: an empty result is honest and a
  full result is not.

The baseline therefore fails every clause of the pass rule except parity, and parity is only green
because both halves score zero `answered`.
