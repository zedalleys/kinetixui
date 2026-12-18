# M5.54 Track C — how the six unresolved queries may and may not be resolved

Written and committed **before** any change, for the same reason `CRITERIA.md` was: the tempting fix
for a missed query is to write the query's words into the entity it should have found, and that
produces a number which measures nothing.

Ancestry: `e0fe356c489de6fd2e5af53a27d50f94d0e60c4f` (M5.53 Track C), itself off
`89a10caed6f0d9df3055fb25ef8a1a9dc084d434`, off `main` `6b1c990e82606edcbd0f782ed4cdc5d26abdaa72`.

## What is still frozen

`queries.json` and `CRITERIA.md` are not edited. Rule 2 forbids touching a `mustInclude` or
`mayInclude` list, and rule 4 forbids writing purpose text at a query. Both still hold, and a pin that
turns out to be wrong is recorded as a **criteria defect** rather than corrected.

## The three causes, measured before deciding

Every one of the six was diagnosed by printing which query tokens landed on which field of the
expected entity:

| query | expected entity missed | landed | needed | cause |
|---|---|---|---|---|
| h3/en, h3/ar | `component:alert` | 1 of 3 | 2 | the query says `alerts` / `تنبيهات`; the entity says `alert` / `تنبيه` |
| h4/en, h4/ar | `component:field` | 1 of 3 | 2 | nothing in "patient intake form" names a Field |
| c3/ar | `component:input-group` | 1 of 4 | 2 | nothing in "checkout payment form" names an Input Group |
| s2/ar | — (`component:timeline` is present, rank 2) | — | — | a device-specific entry outranks it by one prefix match |

Two are engine defects. Four are not.

## Rule 1 — a regular plural may be folded, a broken one may not

Prefix matching is one-directional: the query token must be a prefix of a field token. So a reader
typing the plural of a thing cannot reach the entity named after the singular of that thing — `alerts`
does not match the component titled `Alert`.

A fold is permitted on the **query** token only, as a third and lowest-priority attempt after exact
and prefix, scored as a prefix and never as exact:

- English `-s` and `-es`, stem floor 3.
- Arabic sound plural `ات`, stem floor 3.

It is **not** permitted on field tokens, because 96 corpus tokens end in `s` with a stem that is not
itself a token (`access`, `success`, `pass`, `across`), and folding the corpus would corrupt them. A
fold that hits nothing simply does not match, so the failure mode is the honest one.

Broken plurals stay out: `موعد` / `مواعيد` cannot be related by rule without inventing words, and a
vocabulary lists both forms explicitly. That rule from M5.53 is unchanged — this extends it to the
regular case only.

**Falsified if:** folding changes the verdict of any query other than by adding a match to an entity
whose own name is the singular of a word the reader typed.

## Rule 2 — a term the reader only half-matched is weaker evidence

`iot:DeviceActivity` outranks `component:timeline` on "recent activity log for audit" because it
matched a third token as a prefix. Its matching terms are *qualified* — `سجل الجهاز` is **device** log
— and the reader never said device. `component:timeline`'s matching term `سجل النشاط` is covered by
the query in full.

So: the weight of a keyword match is scaled by how much of the matched field's own text the query
covered. A term whose extra words the reader did not ask for is weaker evidence than a term the
reader matched entirely. This is a property of the pair, not of the entity, so it cannot be aimed at
a kind, a package or a domain.

**Falsified if:** it demotes an entity whose matched term the query covered in full, or if the 48-query
result gets worse on any measure.

## Rule 3 — an over-specified pin is a criteria defect, and is declared, not fixed

`component:field` for "patient intake form" and `component:input-group` for "checkout payment form"
pin *infrastructure* that the sentence never names. Field is a label, a hint and an error tied
together; nobody describing a product asks for one. The only way to make these answer is to write
`intake` or `checkout` into their synonyms, which is rule 4 exactly.

They are reported as criteria defects against `queries.json`, with the pin named, and the file is left
alone. A pass rule that needed them would be a pass rule measuring its own author.

## What a resolution may not do

- Edit `queries.json`, `CRITERIA.md`, or the recorded baseline.
- Add a term to the vocabulary that appears in any frozen query. The existing test pins this; a new
  control arm proves it fires.
- Weaken `minCoverage`, the pass rule, or any gate.
- Touch a Codex-owned file: `components.manifest.json`, `blocks.manifest.json`,
  `docs/business-capabilities.json`, `discovery-index.json`.

## Measured outcome

All rows below are `--mode purpose`. The default `strict` mode answers 20 over the same queries,
so a figure from this table is not comparable with one from a default run.

| arm (all `--mode purpose`) | answered | partial | empty | wrong | pass rule |
|---|---|---|---|---|---|
| M5.53 candidate `e0fe356c` | 42 | 6 | 0 | 0 | PASS |
| + rule 1, the singular fold | 44 | 4 | 0 | 0 | PASS |
| + rule 2, the full-term weight | **45** | 3 | 0 | 0 | PASS |

Rule 1 changed the verdict of h3/en and h3/ar and of nothing else. Rule 2 changed s2/ar, and moved
c3/ar's top result from `block:order-summary` to `component:form`, which is in its `mustInclude` — so
c3/ar is now short only of `component:input-group` rather than led by an entry outside both lists.

### The constant sits on a plateau, measured

`FULL_TERM` is a judgement, so the question is whether the result depends on its exact value. Rerun:

```
for m in 1.0 1.1 1.25 1.4 1.5 1.75 2.0 2.5 3.0; do KX_FULL_TERM=$m node scripts/create-discovery/evaluation/evaluate.mjs --mode purpose; done
```

| multiplier | 1.0 | 1.1 | 1.25 | 1.4 | **1.5** | 1.75 | 2.0 | 2.5 | 3.0 |
|---|---|---|---|---|---|---|---|---|---|
| answered | 44 | 44 | 45 | 45 | **45** | 45 | 45 | 45 | 45 |

One step, between 1.1 and 1.25, and then flat to 3.0. 1.5 is in the middle of that plateau rather than
on its edge, so the result is not an artifact of the number. The `KX_FULL_TERM` override was a
measurement scaffold and is **not** in the shipped engine: the constant is plain, because a tuning knob
in the engine is a tuning knob a later reader will turn. To reproduce the table, make it
`Number(process.env.KX_FULL_TERM ?? 1.5)` in a disposable tree.

## The three that remain, and why

`h4/en`, `h4/ar` and `c3/ar` are **criteria defects**, recorded against `queries.json` and not fixed:

- **h4 pins `component:field`** for "patient intake form". Field is a label, a hint and an error tied
  together — infrastructure that a product description never names. It matches `form` through its own
  term `form field`, one of three tokens, and needs two. The only route to a pass is writing `intake`
  or `patient` into Field's synonyms, which is rule 4.
- **c3/ar pins `component:input-group`** for "checkout payment form". It matches `دفع` (payment) and
  needs two of four. `إتمام الشراء` (checkout) is a flow, not a thing Input Group is for, and adding it
  would be writing at the query.

Both pins were written from the catalogue before the vocabulary existed, which is exactly when a pin
can be wrong in this direction. `queries.json`'s own note anticipates this: *"a wrong pin is recorded
as a criteria defect and this file is NOT edited to match the outcome."*

A pass rule of "≥40 answered" is met at 45 in `--mode purpose` with these three outstanding, so nothing here depends on
resolving them. **Recommendation for the owner:** leave them. They are the part of the instrument that
proves it is not scoring itself.
