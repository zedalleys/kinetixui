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
