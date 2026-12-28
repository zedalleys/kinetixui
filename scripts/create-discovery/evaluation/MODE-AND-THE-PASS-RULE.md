# Which mode the pass rule refers to

`evaluation/CRITERIA.md` is frozen. Under the owner's M5.19-A5 entry A41 it now carries one amended
paragraph naming the mode its pass rule is read in, with an amendment record of its own; no threshold,
query, expected answer or recorded figure changed. This file holds the detail behind that paragraph.

## The pass rule predates the mode it is now used to certify

| | |
|---|---|
| `CRITERIA.md` frozen | commit `6dcf017`, 2026-12-02 **07:53:40 UTC** |
| the `mode` parameter and `purpose` mode introduced | commit `e9aa8ab`, 2026-12-02 **08:10:02 UTC** |

The freeze is an ancestor of the introduction, seventeen minutes earlier. At `6dcf017` the engine had
exactly one matching behaviour — `keywordMatch` required **every** query token to land — which is the
behaviour now named `strict`. `minCoverage` did not exist in `engine.mjs` until `e9aa8ab`.

**So "`answered` ≥ 40 of 48" in CRITERIA.md describes the strict-mode engine.** Measured on the
current candidate, that engine answers **20 of 48** and fails the rule. The **45 of 48** the milestone
reports is a `--mode purpose` figure, produced by a matching behaviour that did not exist when the
rule was written.

## What that does and does not mean

- It is **not** a relaxed threshold. Nobody changed a number: the rule says 40 and the purpose-mode run
  reports 45. The gap is that the rule names no mode, because when it was written there was only one.
- It **is** a cross-mode certification. The governing criteria document and the claimed result refer to
  two different matching behaviours, and the document cannot say so without being edited.
- **45 of 48 is therefore the purpose-mode result and nothing wider.** It is not a measure of general
  discovery accuracy, not a ranking or traffic figure, and not the result of the default invocation.
  The default invocation of the same code over the same queries answers 20.

## The four arms, so the comparison is same-mode

| arm | answered | partial | empty | wrong | verdict |
|---|---|---|---|---|---|
| `--mode purpose` | **45** | 3 | 0 | 0 | PASS |
| `--mode purpose --no-vocabulary` | **3** | 3 | 42 | 0 | FAIL |
| default `strict` | 20 | 6 | 21 | 1 | FAIL |
| `--no-vocabulary` (strict) | 0 | 0 | 48 | 0 | FAIL |

The attribution claim is **45 against a same-mode baseline of 3**.

## The recorded baseline no longer reproduces, and is kept anyway

`evaluation/baseline/baseline.json` records `mode: "default"`, base `6b1c990e…`, and overall
0 answered / 6 partial / 24 empty / **18 wrong**, with Arabic at 0 / 6 / 0 / 18. Re-measured today the
same arm gives 0 / 0 / 48 / 0: the 18 Arabic "wrong" became "empty" because a later stage of this
stack fixed the Arabic tokenizer, which used to yield an empty token list and so match every entity.
The file is left exactly as recorded, because it is the evidence that the Arabic defect was real.
Criterion 5's "strictly worse on every one of those measures" holds against those recorded figures;
against a freshly measured strict baseline the candidate is only *equal* on `wrong`.

`evaluate.mjs` itself names its mode — its first output line is `# run (mode: purpose, vocabulary:
true)` and the JSON form carries `mode`, defaulting to `strict` — so a receipt taken from the tool is
self-describing. Only prose can lose the mode, which is what this file exists to stop.
