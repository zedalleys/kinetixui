import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

// Independent evidence verifier, not a workflow or a required-check replacement.
export function assess(input, repository) {
  const failures = [];
  const requireThat = (condition, code) => {
    if (!condition) failures.push(code);
  };
  const { expected, run, job, check, policy, localBuild } = input;
  requireThat(/^[a-f0-9]{40}$/.test(expected?.head || ""), "INVALID_HEAD");
  if (failures.length) return { verdict: "FAIL", failures };
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: repository,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  try {
    requireThat(
      git("rev-parse", `${expected.head}^{tree}`) === expected.tree,
      "TREE_MISMATCH",
    );
    for (const dependency of expected.dependencies || []) {
      if (!/^[a-f0-9]{40}$/.test(dependency)) {
        failures.push("INVALID_DEPENDENCY");
        continue;
      }
      try {
        git("merge-base", "--is-ancestor", dependency, expected.head);
      } catch {
        failures.push("DEPENDENCY_NOT_CONTAINED");
      }
    }
  } catch {
    failures.push("CANDIDATE_NOT_RESTORED");
  }
  requireThat(
    policy?.strict === true &&
      policy.checks?.length === 1 &&
      policy.checks.every((x) => x.context === "build" && x.app_id === 15368),
    "POLICY_MISMATCH",
  );
  requireThat(
    run?.path?.split("@")[0] === ".github/workflows/ci.yml",
    "PRIMARY_WORKFLOW_MISSING",
  );
  requireThat(
    run?.head_sha === expected.head &&
      job?.head_sha === expected.head &&
      check?.head_sha === expected.head,
    "WRONG_COMMIT",
  );
  requireThat(
    run?.status === "completed" && run?.conclusion === "success",
    "PRIMARY_RUN_NOT_SUCCESS",
  );
  requireThat(
    check?.name === "build" && check?.app?.id === 15368,
    "CHECK_IDENTITY_MISMATCH",
  );
  requireThat(
    check?.status === "completed" && check?.conclusion === "success",
    "REQUIRED_CHECK_NOT_SUCCESS",
  );
  requireThat(
    job?.name === "build" &&
      job?.status === "completed" &&
      job?.conclusion === "success",
    "GENERAL_JOB_NOT_SUCCESS",
  );
  requireThat(
    job?.run_id === run?.id && job?.run_attempt === run?.run_attempt,
    "WRONG_RUN_ATTEMPT",
  );
  requireThat(
    check?.details_url ===
      `https://github.com/zedalleys/kinetixui/actions/runs/${run?.id}/job/${job?.id}`,
    "CHECK_RUN_BINDING",
  );
  for (const name of [
    "Install",
    "Build tokens",
    "Test (@kinetixui/ui)",
    "Build site",
    "Typecheck (all workspaces)",
  ]) {
    const matches = job?.steps?.filter((x) => x.name === name) || [];
    requireThat(
      matches.length === 1 &&
        matches[0].status === "completed" &&
        matches[0].conclusion === "success",
      "REQUIRED_STEP_NOT_SUCCESS:" + name,
    );
  }
  if (localBuild)
    requireThat(
      localBuild.exit === 0 && localBuild.head === expected.head,
      "LOCAL_BUILD_FAILED_OR_MISATTRIBUTED",
    );
  return {
    verdict: failures.length ? "FAIL" : "PASS WITH NOTES",
    failures,
    scope:
      "Primary-CI metadata and optional local build only; not review, deployment, native certification, or a synthetic-merge checkout attestation",
  };
}

if (process.argv[1]?.endsWith("ci-evidence.mjs")) {
  const input = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const result = assess(input, process.argv[3] || process.cwd());
  if (process.argv[4])
    writeFileSync(process.argv[4], JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
  process.exitCode = result.failures.length ? 1 : 0;
}
