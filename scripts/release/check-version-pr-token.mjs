#!/usr/bin/env node
/**
 * The Version PR job's token must be able to do the one thing the job needs: open a pull request.
 *
 * Why this exists. `release.yml`'s version job reads
 * `GITHUB_TOKEN: ${{ secrets.RELEASE_PAT || secrets.GITHUB_TOKEN }}`. GitHub's `||` selects the
 * left operand whenever it is a non-empty string, so it covers an ABSENT RELEASE_PAT and nothing
 * else. A RELEASE_PAT that exists but no longer authenticates — expired, revoked, or rotated with
 * the wrong scopes — is still selected, the fallback never fires, and `changesets/action` fails
 * with a 401 from inside a third-party action. Measured: that state persisted for 32 days before
 * anyone read the log, because a failed version job produces no Version PR and the absence of a PR
 * looks exactly like "no changesets pending".
 *
 * What this asserts, in order, and all of it fail-closed:
 *
 *   1. A token is present at all.
 *   2. It authenticates: `GET /user` for a PAT, or `GET /rate_limit` for the Actions token, which
 *      has no user. A 401 fails here, naming RELEASE_PAT, before the action runs.
 *   3. If RELEASE_PAT is set, the token in use IS RELEASE_PAT and not the fallback — so a silent
 *      demotion to GITHUB_TOKEN, which cannot open a pull request in this organization, is a
 *      failure rather than a surprise two steps later.
 *   4. It can write pull requests: the authenticated identity has `push` on this repository.
 *
 * It makes no change of any kind. Every call is a GET.
 *
 * Run it with KINETIX_TOKEN_PREFLIGHT_SELFTEST=1 for the negative controls, which need no network.
 */
import { argv, env, exit } from "node:process";

const API = env.GITHUB_API_URL || "https://api.github.com";
const failures = [];
const fail = (m) => failures.push(m);

/** The token the version job will actually hand to changesets/action, by the same rule the YAML uses. */
export function selectToken({ releasePat, actionsToken }) {
  // GitHub's `a || b` is a string-truthiness choice, not a validity check. Reproduced exactly.
  const chosen = releasePat ? releasePat : actionsToken;
  return { token: chosen || "", source: releasePat ? "RELEASE_PAT" : actionsToken ? "GITHUB_TOKEN" : "none" };
}

/** What a response means for this check. Anything but 200 is a refusal; 401/403 name the cause. */
export function judgeAuth(status) {
  if (status === 200) return { ok: true };
  if (status === 401) return { ok: false, why: "401 Unauthorized — the token is expired, revoked, or not a valid credential" };
  if (status === 403) return { ok: false, why: "403 Forbidden — the token authenticates but is not permitted here (scopes, or SSO not authorized)" };
  return { ok: false, why: `HTTP ${status} — the token could not be verified, so publication readiness is unknown` };
}

export function judgePermission(permissions) {
  if (!permissions || typeof permissions !== "object") {
    return { ok: false, why: "the repository response carried no permissions block, so write access is unproven" };
  }
  if (permissions.push === true || permissions.maintain === true || permissions.admin === true) return { ok: true };
  return { ok: false, why: `the token's identity has no write access (push=${permissions.push}, maintain=${permissions.maintain}, admin=${permissions.admin}), so it cannot open the Version PR` };
}

async function get(path, token) {
  const res = await fetch(`${API}${path}`, {
    headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "user-agent": "kinetixui-release-preflight" },
  });
  let body = null;
  try { body = await res.json(); } catch { /* a non-JSON body is still a status */ }
  return { status: res.status, body };
}

async function main() {
  const repository = env.GITHUB_REPOSITORY;
  const { token, source } = selectToken({ releasePat: env.RELEASE_PAT, actionsToken: env.ACTIONS_TOKEN });

  if (source === "none") {
    fail("no token at all: neither RELEASE_PAT nor the Actions token reached this step, so the Version PR cannot be opened or pushed");
  } else {
    if (env.RELEASE_PAT && source !== "RELEASE_PAT") {
      fail("RELEASE_PAT is set but the Actions token was selected — the Version PR would be attempted with a token this organization does not permit to open pull requests");
    }
    // A PAT has a user; the Actions token does not, and answers /rate_limit instead.
    const probe = source === "RELEASE_PAT" ? "/user" : "/rate_limit";
    const auth = await get(probe, token);
    const verdict = judgeAuth(auth.status);
    if (!verdict.ok) {
      fail(`${source} does not authenticate against ${probe}: ${verdict.why}. Rotate ${source} before the next release; the \`||\` fallback in release.yml does NOT cover this case.`);
    } else if (repository) {
      const repo = await get(`/repos/${repository}`, token);
      const repoVerdict = judgeAuth(repo.status);
      if (!repoVerdict.ok) fail(`${source} cannot read ${repository}: ${repoVerdict.why}`);
      else {
        const perm = judgePermission(repo.body?.permissions);
        if (!perm.ok) fail(`${source}: ${perm.why}`);
      }
    } else {
      fail("GITHUB_REPOSITORY is unset, so write access could not be checked — this step is meant to run in Actions");
    }
  }

  if (failures.length) {
    for (const f of failures) console.error(`  x ${f}`);
    console.error(`\ncheck:release-token failed (${failures.length} failure(s)). No release action was taken.`);
    exit(1);
  }
  console.log(`check:release-token ok — ${source} authenticates and has write access to ${repository}.`);
}

/* ------------------------------------------------------------------ negative controls */

function controls() {
  const cases = [
    ["an absent RELEASE_PAT falls back", () => selectToken({ releasePat: "", actionsToken: "ghs_x" }).source === "GITHUB_TOKEN"],
    ["a present RELEASE_PAT is selected", () => selectToken({ releasePat: "ghp_x", actionsToken: "ghs_x" }).source === "RELEASE_PAT"],
    ["no token at all is 'none'", () => selectToken({ releasePat: "", actionsToken: "" }).source === "none"],
    ["an expired token (401) is refused", () => judgeAuth(401).ok === false && /expired/.test(judgeAuth(401).why)],
    ["a forbidden token (403) is refused", () => judgeAuth(403).ok === false],
    ["an unexpected status is refused, not assumed good", () => judgeAuth(502).ok === false],
    ["200 is the only pass", () => judgeAuth(200).ok === true],
    ["a read-only identity cannot open the PR", () => judgePermission({ push: false, maintain: false, admin: false }).ok === false],
    ["a missing permissions block fails closed", () => judgePermission(undefined).ok === false],
    ["an empty permissions object fails closed", () => judgePermission({}).ok === false],
    ["push is enough", () => judgePermission({ push: true }).ok === true],
    ["admin is enough", () => judgePermission({ admin: true }).ok === true],
  ];
  let bad = 0;
  for (const [name, fn] of cases) {
    let ok = false;
    try { ok = fn() === true; } catch { ok = false; }
    console.log(`${ok ? "  ok  " : "  x   "}${name}`);
    if (!ok) bad++;
  }
  if (bad) { console.error(`\ncheck:release-token controls failed (${bad} of ${cases.length}).`); exit(1); }
  console.log(`\nPASS: ${cases.length} release-token controls — the judgement refuses every state it must refuse.`);
}

if (argv.includes("--controls") || env.KINETIX_TOKEN_PREFLIGHT_SELFTEST === "1") controls();
else await main();
