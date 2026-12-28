# Deployment

> Status: this document describes the deployment contract introduced by the release-isolation
> configuration change. The repository half of that change is in place. **The Vercel dashboard half
> is not**, and until it is, production still deploys from `main`. The migration is an owner
> decision; see [Migration](#migration).

## The contract

| Act | Where it happens | What it does | What it does not do |
| --- | --- | --- | --- |
| Source integration | merge into `main` | changes the code of record; regenerates Version PR #622 | does not deploy, does not publish |
| Version release | merge the Version PR | queues an npm publication | does not itself publish |
| npm publication | the `publish-npm` environment's approval | publishes packages | does not deploy the website |
| Production deployment | advance `release` to an approved commit | deploys kinetixui.com | does not change `main`, does not publish |

Before this change, the first row did all of the first three rows' work at once: a push to `main` was
simultaneously integration, Version PR regeneration and a production deployment of kinetixui.com —
one act, three effects, no separate decision. That is why a four-file scripts-only merge (#605,
`80ab4a27`) deployed the production website. The split exists so that deploying is something someone
chooses, naming the commit.

## Deploying

```sh
git fetch origin
git push origin <full-40-character-sha>:refs/heads/release
```

Rules that make this a provenance record rather than a habit:

- **An exact commit, never a branch name.** `git push origin main:release` deploys whatever `main`
  happens to point at, which is the property this design removes. Push the sha.
- **Fast-forward only**, so `release` is an append-only log of what has been live. A rollback is the
  one deliberate exception (below).
- **The sha must be an ancestor of `main`**, so nothing reaches production that has not been
  integrated and reviewed.

**Until the first promotion after the migration, a push to `release` builds but does not go live.** On
2026-12-28 kinetixui.com served an older deployment while three newer production builds from `main` had
finished without taking the domain. That is what Vercel documents after an Instant Rollback: it turns
off automatic domain assignment until someone promotes a deployment. So check the build at its own
URL, then promote it in Vercel. That promotion also turns automatic assignment back on, and later
pushes to `release` go live by themselves.

What was deployed, and when, is then readable from git — `git log --first-parent release` — and not
only from the Vercel dashboard. Vercel records the same sha on the deployment as
`meta.githubCommitSha`, so the two can be checked against each other.

## Rollback

```sh
git push --force-with-lease origin <earlier-approved-sha>:refs/heads/release
```

This is the point of the design. It moves the site back to a commit that was already live and
approved, and it **changes nothing on `main`** — so unrelated improvements that were merged after
the bad one stay merged, keep their review evidence, and need no reverts. Under the previous wiring
the only equivalents were Vercel Instant Rollback, whose nearest healthy target was a deployment
from well before several merged fixes, or a chain of revert PRs on `main`, each of which is itself
another deployment.

`--force-with-lease` is deliberate: it fails rather than silently discarding a `release` that moved
under you.

A rollback is still a production deployment. It needs the same authorization as a forward one.

## What keeps `main` from deploying

Two halves, and only one of them is in this repository:

1. **`git.deploymentEnabled.main: false`** in `vercel.json` and `apps/web/vercel.json`. Tracked, so
   removing it shows up in a diff and fails `pnpm check:deploy-isolation` — a gate with ten negative
   controls, five injected causes against each file, that run in CI inside the existing web test
   step (`apps/web/src/lib/deploy-isolation.test.ts`). No workflow change and no added permission
   were needed to get it hosted execution.
2. **Vercel's Production Branch setting**, which must be `release`. This one lives in the dashboard.
   It can be changed back in a place no diff records and no test can read, which is exactly why the
   first half is written down and defended.

Vercel reads `vercel.json` from the project's Root Directory, and that is **measured, not
inferred**: the Vercel GitHub integration's own payload on PR #673 reports
`"rootDirectory": "apps/web"` for project `prj_4wL0DZo2xUDDZYxccGsXVRZPflJC`. So
`apps/web/vercel.json` is the load-bearing file, and the root `vercel.json` is **inert for this
project** — including its four `codex/*` exclusions, which have never done anything. The line is
kept in both anyway, as defence in depth should the Root Directory ever change; the gate requires
both for the same reason.

## Preventing unintended pushes to `release`

- No workflow in `.github/workflows/` writes to `release`. The branch is advanced only by someone
  pushing an explicit sha.
- The branch already exists. It was created on 2026-11-24 at `6b1c990e`, which on 2026-12-28 was four
  commits **behind** the live commit. Step 2 of the [migration](#migration) moves it forward before
  Vercel is pointed at it.
- A GitHub ruleset restricting who may push to `release` would make this enforced rather than
  conventional. That is a protected-settings change and needs its own authorization; it is **not**
  part of the configuration change this document ships with.

## Migration

`release` is put on the live commit first, Vercel is switched second, and the configuration change is
merged last. Each of steps 2, 4 and 5 needs the owner's own approval, naming the exact commit.

1. **Record what is live.** In Vercel, open the deployment serving kinetixui.com and note its id and
   commit. On 2026-12-28 that was `dpl_7yGrcnHDMyzzAu51EmhLFm8bbbwA`, commit
   `930f05c29e66847494ddbb02c89fcb6a365860cf`. Read it again on the day; if it differs, use the new
   values below and get approval for them.
2. **Move `release` to the live commit**, while Production Branch is still `main`:

   ```sh
   git fetch origin
   git merge-base --is-ancestor origin/release <live-sha> && git push origin <live-sha>:refs/heads/release
   ```

   This is a fast-forward and produces a preview at most. If the first command fails, stop: `release`
   holds something the live site does not.
3. **Check it.** `git ls-remote origin refs/heads/release` prints the live sha, and kinetixui.com is
   still on the deployment from step 1. Do not continue otherwise.
4. **Switch Vercel.** Confirm the Root Directory is `apps/web`, then set the Production Branch to
   `release` (Project Settings, Environments, Production). Check kinetixui.com again. If Vercel builds
   anything here, it builds the commit that is already live.
5. **Merge the configuration change into `main`.** `main` is no longer the production branch, so this
   merge cannot start a production deployment. `git.deploymentEnabled.main: false` then stops its
   previews too, and keeps `main` from deploying if the dashboard setting is ever changed back.
6. **Verify.** The merge and the next ordinary merge into `main` show no production deployment in
   Vercel, and kinetixui.com is unchanged.

**Do not merge first.** With Production Branch still `main`, the merge may start one more production
build, because Vercel does not document which commit's configuration it reads. That build would carry
all of current `main`, eight commits ahead of the live site on 2026-12-28. After it, `main` would be
excluded while still the production branch, so nothing could deploy until the switch.

### Undoing the migration

| Reached | To undo |
| --- | --- |
| Step 2 | Nothing is live from `release`. Leave it, or restore the old value: `git push --force-with-lease=refs/heads/release:<live-sha> origin 6b1c990e82606edcbd0f782ed4cdc5d26abdaa72:refs/heads/release` |
| Step 4 | Set Production Branch back to `main` |
| Step 5 | Revert the merge on `main` **first**, while `release` is still the production branch, so the revert deploys nothing to production. Then set Production Branch back to `main` |
| The site itself changed | In Vercel, use Instant Rollback to the deployment recorded in step 1. It needs no rebuild. Do not delete that deployment |
