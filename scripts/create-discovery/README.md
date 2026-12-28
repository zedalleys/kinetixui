# Industry discovery — local search and facet foundation

Finding a component or block by **business purpose** rather than by name: "what can I use for a healthcare
appointment screen", "what ships on Angular for commerce", "what is only a proposal". Built for Create Studio's
discovery need, independently testable, and local only.

```
node scripts/create-discovery/corpus.mjs                     provenance + shape summary
node scripts/create-discovery/corpus.mjs --write-fixture      refresh the frozen fixture
node --test scripts/create-discovery/test/run.mjs             30 engine assertions
node --test scripts/create-discovery/test/purpose.mjs         33 purpose-vocabulary assertions
node --test scripts/create-discovery/test/server-containment.mjs
                                                             9 containment controls on the harness server
node scripts/create-discovery/harness/build.mjs               assemble the dev-only harness
node scripts/create-discovery/test/browser.mjs                44 rendered assertions in Chromium
node scripts/create-discovery/test/controls.mjs               42 negative controls
node scripts/create-discovery/evaluation/evaluate.mjs --mode purpose
                                                             the 48 frozen queries, purpose mode
```

## The counts above are measured, and the recall figure belongs to one mode

Every number in that block was re-run at this commit, because the counts here drifted once already:
later stages added assertions and control arms without restating the header, so it claimed 29, 32
and 12 where the suites actually run **30, 44 and 40**.

**`evaluate.mjs` has two modes, and they give different answers on identical data.** Over the 48
frozen queries:

| invocation | answered | partial | empty | wrong | verdict |
|---|---|---|---|---|---|
| `--mode purpose` | **45 of 48** | 3 | 0 | 0 | **PASS** — en 23 / ar 22 |
| default, `strict` | 20 | 6 | 21 | 1 | FAIL |
| `--mode purpose --no-vocabulary` — the same-mode baseline | 3 | 3 | 42 | 0 | FAIL |
| `--no-vocabulary` (strict, for completeness) | 0 | 0 | 48 | 0 | FAIL |

`strict` requires every query token to land, which is the right rule when a reader names a thing.
`purpose` requires half, rounded up, which is the rule for a sentence describing a goal — and that is
what this vocabulary was built for. **So "45 of 48" is a `--mode purpose` figure and should never be
quoted without its mode**: the default invocation answers 20 on the same corpus and the same text.
The attribution baseline is the **same-mode** arm: `--mode purpose --no-vocabulary` answers **3 of
48**, not 0, because in purpose mode half the tokens can land on an entry's existing name or tags.
So the gain is 45 against 3, and the Arabic half goes 0 to 22, which is the vocabulary's entirely.
The 0-of-48 figure belongs to the *strict* no-vocabulary arm; quoting it beside a purpose-mode
result crosses modes, which is the mistake this whole section exists to prevent.

`--mode loose`, or any other unrecognised mode, also answers 0 of 48. That is deliberate, not a
defect: only `strict` and `purpose` exist, and an unknown mode is reported as an `unknown-mode`
diagnostic naming the supported pair instead of being silently treated as one of them.

Which mode the milestone's pass rule itself refers to is recorded in
[`evaluation/MODE-AND-THE-PASS-RULE.md`](evaluation/MODE-AND-THE-PASS-RULE.md).

## What owns what

| File | Role |
|---|---|
| `corpus.mjs` | READ-ONLY adapter: canonical artifacts → one normalised corpus. Writes nothing back. |
| `engine.mjs` | Pure `search(corpus, query)`. No I/O, no clock, no randomness, no module state. |
| `fixtures/corpus.fixture.json` | Frozen corpus with every source file's sha256. |
| `harness/` | Development-only static page. Not a route, not in any site build. |
| `test/` | The engine suite, the rendered gate, and the negative controls. |

It adds no dependency, modifies no canonical artifact, and defines no identifier of its own: entity keys and
vocabulary ids come from `scripts/create-schema/registries.mjs`, the repository's existing namespace registry,
and `corpus.mjs` throws if it ever exposes an id that registry does not contain.

## The four decisions

**A facet count is computed with the other facets applied.** The number beside a chip is the number of results
clicking it gives. A count over the whole corpus is what `/components` ships today — two business chips both
reading `11` above a grid of one — and one assertion checks the property for every option of every facet.

**An unknown value matches nothing; it is not ignored.** Ignoring it widens the view and the reader cannot
tell. Every unknown name or value is also returned in `diagnostics`.

**A facet with no canonical source is refused by name.** `pageType`, `device` and `industryMaturity` are the
three a Create Studio user asks for first. No canonical artifact defines any of them, so the engine returns
`facet-unavailable` with the reason. Approximating one would be indistinguishable from real coverage.

**Every result carries its reasons.** `matches` names the field, the space, the value and the weight behind
each contribution, so "why is a payments component under agriculture" has an answer (a shared roadmap row)
rather than reading as declared industry coverage.

## Six states, kept apart

`capabilityState(entity, platform)` returns `registered`, `proposed`, `implementedLocally`, `integrated`,
`published` and `verifiedPlatformSupport` separately. A proposal has no platforms, no evidence and
`integrated: false`; the 95 roadmap proposals are searchable but can never read as installable. The eight
`pro` rows carry no restriction and no privilege.

## Honest limitations

- The harness is painted by `@kinetixui/angular`'s published class contract and the canonical token sheets. It
  does **not** instantiate Angular or React components, so its rendered evidence is about this page's layout,
  keyboard behaviour, RTL and dark mode — never about a component's framework implementation. Two controls are
  the harness's own because the package publishes no class for them (the skip link, and the facet checkbox,
  since `.kx-checkbox` paints a button with `aria-checked`, not a native input); both spend the same tokens.
- `browser.mjs` runs whatever Chromium is available locally and records its version. That is **not** the
  repository's playwright pin, so no pinned verdict is claimed here.
- `publishedOn` reads `verification.json`'s `published` kind, which exists for components and not for blocks,
  so no block reports as published on any platform.
- Live-region text is not screen-reader speech, and nothing here measures speech.

## The harness server reads an allowlist, never a request-derived path
`test/browser.mjs` serves the built harness over loopback so the rendered checks have something to
load. Until this correction it read `` `${DIR}${file}` ``, where `file` came from `req.url` — so a
request value determined the path a file was read from, and `/../secret` left the harness directory.
CodeQL's default setup reported it on PR #695 as alert 31, "Uncontrolled data used in path
expression", at `test/browser.mjs:41`.

The repair is not a check on the concatenated path. `test/harness-allowlist.mjs` enumerates the
built harness once, resolving each real file under `realpathSync(DIR)`, skipping symlinks and the
`evidence/` directory, and keyed by the served identifier. A request can then only **select** an
existing entry: `selectEntry` decodes the target, maps `/` to `/index.html`, and returns either an
entry the allowlist already holds or `null`. No request value reaches `readFileSync`.

`test/server-containment.mjs` is the control set: 9 arms covering reachability of every built file,
unknown identifiers, eight traversal spellings, absolute and malformed targets, a sibling directory
that shares the root's prefix, symlink escape, that no refused request returns protected bytes, a
conflicting allowlist key, and a regression arm that reconstructs the path the old concatenation
produced and proves it resolved outside the root. With the pre-correction behaviour restored in a
disposable tree, 7 of the 9 arms fail; with the correction, 9 of 9 pass.
