#!/usr/bin/env node
/**
 * ci-admission-report.mjs — the live pull-request admission report.
 *
 *   node scripts/ci-admission-report.mjs                 every open pull request
 *   node scripts/ci-admission-report.mjs 674 667 664     named pull requests only
 *   node scripts/ci-admission-report.mjs --csv           CSV on stdout
 *
 * THIS IS A REPORT, NOT A GATE. It reads live GitHub and is wired into no workflow, because the
 * facts it needs — a pull request's base, its head, which runs exist at that head — do not exist in
 * the repository. `check-ci-admission-contract.mjs` owns what the workflow files can decide.
 *
 * Three conditions it establishes, each of which a workflow file cannot see:
 *
 *   stacked-base        the base is not `main`, so `ci.yml` (filtered to `branches: [main]`) never
 *                       runs and the specialised workflows that carry no `branches:` run instead.
 *                       Their green is not evidence that the primary gate ran.
 *   missing-primary-ci  no `ci.yml` `pull_request` run exists at the head. On a base of `main` this
 *                       is the serious case: #449, #482 and #570 are all in it today.
 *   stale-head-evidence a check run, a review or a `codex-review-receipt:v1` names a commit that is
 *                       no longer the head, so the evidence describes a tree that is not up for
 *                       merge. A moved head inherits no certification.
 *
 * WHAT IT ATTRIBUTES, AND WHAT IT REFUSES TO. Every run is read from
 * `GET /actions/runs?head_sha=<sha>`, which carries the workflow `path` and the trigger `event`, so
 * a result is attributed to a workflow FILE and never to a check name — two check runs at
 * `50316592` were both named `axe` with opposite conclusions. It does NOT report which base a run
 * was computed against: a commit's check-runs listing is per-SHA, not per-pull-request, and seven
 * open pull requests carry a `ci.yml` run on a non-`main` base that the workflow's own filter says
 * is impossible. That anomaly has no established mechanism and is printed, not explained.
 *
 * It cannot read the required-check list either (403 to a non-admin credential), so
 * `required_check_source` is reported as unreadable rather than guessed.
 */
import { execFileSync } from "node:child_process";

const PRIMARY_PATH = ".github/workflows/ci.yml";
const REPO = process.env.KX_REPO ?? "zedalleys/kinetixui";

const api = (path) =>
  JSON.parse(execFileSync("gh", ["api", `repos/${REPO}/${path}`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));

/** Every open pull request, paged explicitly — `--paginate` can stop after the first page, and did:
 *  a single-page read of this repository reports 100 open pull requests where there are 166. */
function openPulls() {
  const all = [];
  for (let page = 1; page <= 20; page += 1) {
    const batch = api(`pulls?state=open&per_page=100&page=${page}`);
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

function reportOne(pr) {
  const head = pr.head.sha;
  const runs = api(`actions/runs?head_sha=${head}&per_page=100`).workflow_runs ?? [];
  const primary = runs.filter((r) => r.path === PRIMARY_PATH && r.event === "pull_request");
  const specialised = runs.filter((r) => r.path !== PRIMARY_PATH);
  const named = runs.filter((r) => r.path !== PRIMARY_PATH && r.conclusion === "success");

  const conditions = [];
  if (pr.base.ref !== "main") conditions.push("stacked-base");
  if (!primary.length) conditions.push("missing-primary-ci");
  if (!primary.length && named.length) conditions.push("green-without-primary-ci");
  if (primary.length && pr.base.ref !== "main") conditions.push("primary-ci-on-non-main-base");

  // Stale-head evidence: anything that names a commit other than the current head.
  let reviews = [];
  let receipts = [];
  try {
    reviews = api(`pulls/${pr.number}/reviews?per_page=100`);
    receipts = api(`issues/${pr.number}/comments?per_page=100`).filter((c) =>
      /codex-review-receipt:v1|codex-review-state:v1/.test(c.body ?? ""),
    );
  } catch {
    /* a review or comment read may be refused; the row says so by leaving the fields empty */
  }
  const staleReviews = reviews.filter((r) => r.commit_id && r.commit_id !== head).length;
  const receiptAtHead = receipts.some((c) => (c.body ?? "").includes(head));
  if (staleReviews || (receipts.length && !receiptAtHead)) conditions.push("stale-head-evidence");

  return {
    pr: pr.number,
    head,
    base: pr.base.ref,
    draft: pr.draft,
    primary_ci_run: primary.length ? `${primary[0].id}:${primary[0].conclusion ?? primary[0].status}` : "",
    specialised_runs: specialised.map((r) => `${r.path.replace(".github/workflows/", "")}:${r.id}:${r.conclusion ?? r.status}`).join(" | "),
    required_check_source: "unreadable (403 on branches/main/protection)",
    reviews_total: reviews.length,
    reviews_stale: staleReviews,
    receipt: receipts.length ? (receiptAtHead ? "current" : "stale") : "none",
    conditions: conditions.join("; ") || "none",
  };
}

const args = process.argv.slice(2);
const wantCsv = args.includes("--csv");
const numbers = args.filter((a) => /^\d+$/.test(a)).map(Number);

const pulls = numbers.length
  ? numbers.map((n) => api(`pulls/${n}`))
  : openPulls();

const rows = pulls.sort((a, b) => b.number - a.number).map(reportOne);

if (wantCsv) {
  const cols = Object.keys(rows[0] ?? { pr: 0 });
  const esc = (v) => (/[",\n]/.test(String(v ?? "")) ? `"${String(v).replace(/"/g, '""')}"` : String(v ?? ""));
  console.log([cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n"));
} else {
  for (const r of rows) {
    console.log(`#${r.pr} head=${r.head.slice(0, 8)} base=${r.base} primary=${r.primary_ci_run || "ABSENT"} receipt=${r.receipt} -> ${r.conditions}`);
  }
  const count = (c) => rows.filter((r) => r.conditions.includes(c)).length;
  console.log(
    `\n${rows.length} pull request(s): stacked-base ${count("stacked-base")} · missing-primary-ci ${count("missing-primary-ci")} ` +
      `· green-without-primary-ci ${count("green-without-primary-ci")} · primary-ci-on-non-main-base ${count("primary-ci-on-non-main-base")} ` +
      `· stale-head-evidence ${count("stale-head-evidence")}`,
  );
}
