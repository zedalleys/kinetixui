# CI admission policy — what a green required check is allowed to mean

A required status check is matched by its **context name** and nothing else. That single fact is the whole
reason this document exists.

## The defect this policy closes

Branch protection on `main` requires one context, `build`, from app `15368` (GitHub Actions), with
`strict: true`. Four workflows declared a job called `build`:

| Workflow | Job (before) | Job (now) |
|---|---|---|
| `.github/workflows/ci.yml` | `build` | `build` — the primary build, and the only one |
| `.github/workflows/native-compose.yml` | `build` | `compose-build` |
| `.github/workflows/native-flutter.yml` | `build` | `flutter-build` |
| `.github/workflows/native-swiftui.yml` | `build` | `swiftui-build` |

This was not a theoretical collision. Pull request **#630**, head
`474e6da3d494923361cf821e6369bf6398edcaeb`, carries **three** successful check runs named `build`, and not
one of them is the primary build:

| Check run id | Run id | Workflow | Conclusion |
|---|---|---|---|
| `133473354616` | `43916898872` | `native-compose.yml` | success |
| `133473353683` | `43916898813` | `native-swiftui.yml` | success |
| `133473353387` | `43916898939` | `native-flutter.yml` | success |

`ci.yml` never ran for that head, because `#630` targets an intermediate branch and `ci.yml` triggers on
`pull_request: branches: [main]`. Retarget `#630` to `main` and the required `build` context is already
green — from three jobs that never compiled the site, never typechecked the workspaces and never ran the
release gates.

By contrast, current `main` at `50b408be9e23bb030c31d227c3672a9b738e0063` has exactly **one** check run
named `build`: job `155799829433` in run `50493071699`, from `ci.yml`. Nothing was wrong with that commit's
evidence. The hole only opens where a specialised workflow fires and the primary one does not.

Cite a check run by **run id and job id**, never by name. `build` was ambiguous until this change;
`consumer-negative-controls`, `axe` and `publish` still are, and `.github/required-checks.json` records
them as such.

## What enforces it

- **`.github/required-checks.json`** records, for each required context, the one workflow and job allowed
  to produce it, and the steps that make it substantive. It also registers every job name declared by more
  than one workflow, with a reason.
- **`pnpm check:ci-check-identity`** proves, offline, that each required context resolves to exactly one
  declared job in the recorded workflow; that the job has no `if:` and no `continue-on-error`; that its
  `pull_request` trigger covers the protected branch and carries no path filter; that the substantive steps
  each appear once, unconditional, and not `continue-on-error`; and that no new duplicate job name has
  arrived unannounced.
- **`pnpm check:ci-check-identity-controls`** restores each of those defects one at a time — the original
  `build` collision included, verbatim — and requires the gate to fail with the right message, restoring
  the tree byte-for-byte afterwards.

Both run inside `ci.yml`'s `build` job, immediately after `Install`. A gate that guards this job's identity
should not sit behind forty minutes of this job's work.

### What it cannot do

It cannot read GitHub. It does not know whether live branch protection still requires what this file
records, whether a hosted run happened, or whether a run belongs to the commit it claims.

- **Protection drift** is an owner readback:
  `gh api repos/zedalleys/kinetixui/branches/main/protection --jq '.required_status_checks'` must agree with
  `.github/required-checks.json`. Nothing automated can close this without write access to protection,
  which this session does not have and does not want.
- **Run-to-commit attribution** is `verification/m628/freshness.mjs`, over
  `verification/m627/ci-evidence.mjs`. Run it as a preflight before an admission decision. Its scope is
  metadata and real Git ancestry: it is **not** a hosted check, it emits no status, and a PASS from it is
  not permission to merge. A check run's `head_sha` is not automatically the commit a `pull_request` build
  checked out.

## The nine admission cases

| # | Case | What must hold | Where it is proven |
|---|---|---|---|
| 1 | Clean `main`-targeted pull request | Exactly one check run named `build`, from `ci.yml`, at the exact head, with every substantive step successful | Hosted: `main` at `50b408be` → one `build`, job `155799829433`, run `50493071699`. Locally: `check:ci-check-identity` |
| 2 | Stacked pull request | **Not admissible as it stands.** `ci.yml` does not fire for a base other than `main`, so no primary build exists for that head. A specialised `build` must not stand in for it | Hosted: `#630` has three native `build` checks and no `ci.yml` run. The rename makes that absence visible instead of satisfying |
| 3 | Current-`main` cumulative composition | The stack is composed onto current `main` as one `main`-targeted head; `ci.yml` runs on that head; `expected.currentMain` is pinned from a fresh authoritative read and is an ancestor | `verification/m628` freshness preflight, then case 1 on the composed head |
| 4 | Missing required job | A required context no workflow declares fails loudly rather than blocking silently; a required job renamed out from under the policy fails | `check:ci-check-identity` controls 2 and 3; `GENERAL_JOB_NOT_SUCCESS` in the m627 assessor |
| 5 | Specialised build-name collision | A specialised job may never share a name with a required context | `check:ci-check-identity` control 1, which restores the historical defect verbatim |
| 6 | Genuine build failure | A failing step must reach the required check: no `continue-on-error`, no `if:` on a substantive step, no job-level `continue-on-error` | `check:ci-check-identity` controls 5, 9 and 10; M6.27's two real UI build-fault experiments and their restorations |
| 7 | Conflict | A conflicted pull request has no executable merge, so there is nothing for a required build to speak about. `#482` and `#570` target `main`, are dirty, and have zero primary exact-head runs. Resolve the conflict first; the resolved head is then case 1 or case 3 | Resolution is per-case. The Carousel chain's resolved composition is the worked example |
| 8 | Outdated head | `strict: true` already requires the branch to be current, and the preflight additionally requires real ancestry from the pinned current `main` | `verification/m628` → `OUTDATED_OR_UNRELATED_BASE` |
| 9 | Legitimate workflow exclusions | A path-filtered or conditional **specialised** gate is allowed, and its absence is classified NOT EXECUTED rather than counted as a passing required build. The **primary** build may never be path-filtered or conditional | `check:ci-check-identity` controls 4, 6 and 7. The native workflows keep their path filters; only the rename changed |

## What this does not authorise

No branch-protection change, no unconditional green status, no admin bypass, no expansion of the full CI
matrix to every intermediate branch, and no merge. Making the stacked population admissible is case 3 —
composition onto current `main` — not a new required check on intermediate branches.
