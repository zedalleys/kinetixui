/**
 * check-ci-check-identity.mjs — a required status check has to mean one job, and that job has to run.
 *
 *   node scripts/check-ci-check-identity.mjs
 *
 * GitHub matches a required status check by its CONTEXT NAME and nothing else. This repository requires
 * `build` on main, and four workflows declared a job called `build`: ci.yml, native-compose.yml,
 * native-flutter.yml and native-swiftui.yml. The three native ones are path-filtered, so on a pull request
 * that touches only packages/ui-compose/** the specialised Compose job posts a check run named `build`.
 * The required context is then satisfied by a name that does not belong to the primary build. That is the
 * defect: the gate is green and nobody can say which job it is green about.
 *
 * Nothing here talks to GitHub. It reads .github/required-checks.json — the recorded policy — and the
 * workflow files, and proves four things offline:
 *
 *   1. Each required context resolves to EXACTLY ONE declared job, in the workflow the policy names.
 *   2. That job is unconditional: no job-level `if:`, no `continue-on-error`. A skipped required job
 *      satisfies branch protection, which is the same hole wearing different clothes.
 *   3. Its workflow's `pull_request` trigger covers the protected branch and carries NO path filter. A
 *      path-filtered required build simply does not register on the pull requests it was meant to judge.
 *   4. The steps the policy calls substantive each appear exactly once in that job, unconditional and not
 *      `continue-on-error`. "The job succeeded" and "the job built anything" are different claims.
 *
 * Any job name declared by more than one workflow must be written down in `knownDuplicateJobNames` with a
 * reason, so a new collision cannot arrive unannounced; a required context may never be listed there.
 *
 * What this does NOT prove: that live branch protection still requires what this file records, that a
 * hosted run happened, or that a run belongs to the commit it claims. Those need the network. The first is
 * an owner readback (docs/ci/admission-policy.md); the last two are verification/m628/freshness.mjs, run as
 * a preflight against real Git objects before an admission decision.
 */
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";

const root = fileURLToPath(new URL("..", import.meta.url));
const POLICY = ".github/required-checks.json";
const WORKFLOW_DIR = ".github/workflows";

const problems = [];
const fail = (message) => problems.push(message);

const policy = JSON.parse(readFileSync(`${root}/${POLICY}`, "utf8"));
const workflowFiles = readdirSync(`${root}/${WORKFLOW_DIR}`)
  .filter((name) => name.endsWith(".yml") || name.endsWith(".yaml"))
  .sort()
  .map((name) => `${WORKFLOW_DIR}/${name}`);

const workflows = new Map();
for (const path of workflowFiles) {
  try {
    workflows.set(path, yaml.load(readFileSync(`${root}/${path}`, "utf8")) ?? {});
  } catch (err) {
    fail(`${path}: is not parseable YAML — ${err.message}`);
  }
}

/**
 * `on:` is the one key in a workflow that YAML 1.1 reads as the boolean true, so js-yaml hands it back
 * under the key `true`. Reading only `on` silently finds nothing and every trigger assertion below would
 * pass vacuously — which is exactly the shape of failure this file exists to prevent.
 */
const triggersOf = (workflow) => workflow?.on ?? workflow?.true ?? {};
const jobsOf = (workflow) => workflow?.jobs ?? {};

// Who declares what. A job's id is what becomes the check-run name when the job carries no `name:`.
const declaredBy = new Map();
for (const [path, workflow] of workflows) {
  for (const [id, job] of Object.entries(jobsOf(workflow))) {
    const checkName = typeof job?.name === "string" ? job.name : id;
    if (!declaredBy.has(checkName)) declaredBy.set(checkName, []);
    declaredBy.get(checkName).push({ path, id, job });
  }
}

const requiredContexts = new Set((policy.required ?? []).map((entry) => entry.context));

for (const entry of policy.required ?? []) {
  const { context, workflow: expectedPath, job: expectedJob, substantiveSteps = [] } = entry;
  const declarations = declaredBy.get(context) ?? [];

  if (declarations.length === 0) {
    fail(
      `Required check "${context}" is declared by no workflow. Branch protection requires a context that ` +
        `nothing can produce, so every pull request is blocked. Either a workflow or ${POLICY} is wrong.`,
    );
    continue;
  }

  if (declarations.length > 1) {
    const where = declarations.map((d) => `${d.path} (job "${d.id}")`).join(", ");
    fail(
      `Required check "${context}" is declared by ${declarations.length} workflows: ${where}. GitHub matches ` +
        `a required context by name alone, so any one of them can satisfy it and the gate no longer says ` +
        `which job ran. Give the specialised jobs distinct names — compose-build, flutter-build, ` +
        `swiftui-build — and leave "${context}" to ${expectedPath}.`,
    );
    continue;
  }

  const [declaration] = declarations;
  if (declaration.path !== expectedPath || declaration.id !== expectedJob) {
    fail(
      `Required check "${context}" resolves to ${declaration.path} (job "${declaration.id}"), but ${POLICY} ` +
        `records ${expectedPath} (job "${expectedJob}"). One of the two moved.`,
    );
    continue;
  }

  const job = declaration.job ?? {};
  if (job.if !== undefined)
    fail(
      `${expectedPath}: job "${expectedJob}" carries \`if: ${job.if}\`, and it is the required check ` +
        `"${context}". A skipped job reports a conclusion that satisfies branch protection, so a condition ` +
        `here is a way for the required build to pass without building.`,
    );
  if (job["continue-on-error"] !== undefined && job["continue-on-error"] !== false)
    fail(
      `${expectedPath}: job "${expectedJob}" sets \`continue-on-error\`, and it is the required check ` +
        `"${context}". It would report success over a failed build.`,
    );

  const pullRequest = triggersOf(workflows.get(expectedPath)).pull_request;
  if (pullRequest === undefined) {
    fail(
      `${expectedPath}: has no \`pull_request\` trigger, so the required check "${context}" never registers ` +
        `on a pull request.`,
    );
  } else {
    const filters = pullRequest ?? {};
    for (const key of ["paths", "paths-ignore"])
      if (filters[key])
        fail(
          `${expectedPath}: the \`pull_request\` trigger carries \`${key}\`, and this workflow owns the ` +
            `required check "${context}". A path-filtered required build does not register on the pull ` +
            `requests it was meant to judge; it is the primary build and must run on all of them.`,
        );
    const branches = filters.branches;
    if (branches && !branches.includes(policy.protectedBranch))
      fail(
        `${expectedPath}: the \`pull_request\` trigger covers ${JSON.stringify(branches)}, which does not ` +
          `include the protected branch "${policy.protectedBranch}".`,
      );
  }

  const steps = Array.isArray(job.steps) ? job.steps : [];
  for (const name of substantiveSteps) {
    const matches = steps.filter((step) => step?.name === name);
    if (matches.length !== 1) {
      fail(
        `${expectedPath}: job "${expectedJob}" declares the step "${name}" ${matches.length} times; ` +
          `${POLICY} calls it substantive and expects exactly one. A required build that no longer runs it ` +
          `is green about less than it was.`,
      );
      continue;
    }
    const [step] = matches;
    if (step.if !== undefined)
      fail(
        `${expectedPath}: step "${name}" carries \`if: ${step.if}\`. It is one of the steps that makes the ` +
          `required check "${context}" substantive, and a conditional step can skip while the job passes.`,
      );
    if (step["continue-on-error"] !== undefined && step["continue-on-error"] !== false)
      fail(
        `${expectedPath}: step "${name}" sets \`continue-on-error\`, so its failure would not reach the ` +
          `required check "${context}".`,
      );
  }
}

for (const [checkName, declarations] of [...declaredBy].sort()) {
  if (declarations.length < 2) continue;
  const where = declarations.map((d) => d.path).join(", ");
  if (requiredContexts.has(checkName)) continue; // already reported above, with the fix
  if (!Object.prototype.hasOwnProperty.call(policy.knownDuplicateJobNames ?? {}, checkName))
    fail(
      `The job name "${checkName}" is declared by ${declarations.length} workflows (${where}) and is not ` +
        `recorded in \`knownDuplicateJobNames\` in ${POLICY}. Two check runs that share a name cannot be ` +
        `told apart by name, which is how the required "build" collision happened. Either give them ` +
        `distinct names, or write the duplicate down with the reason it is tolerable.`,
    );
}

for (const checkName of Object.keys(policy.knownDuplicateJobNames ?? {})) {
  if (requiredContexts.has(checkName))
    fail(
      `${POLICY}: "${checkName}" is a required context AND is listed in \`knownDuplicateJobNames\`. A ` +
        `required check may never be a tolerated duplicate.`,
    );
  if ((declaredBy.get(checkName) ?? []).length < 2)
    fail(
      `${POLICY}: "${checkName}" is recorded as a known duplicate, but it is no longer declared by two or ` +
        `more workflows. Remove the entry rather than leaving a stale exception in the register.`,
    );
}

if (problems.length) {
  for (const problem of problems) console.error(problem);
  console.error(`\ncheck:ci-check-identity — ${problems.length} problem(s).`);
  process.exit(1);
}

const summary = (policy.required ?? [])
  .map((entry) => `"${entry.context}" -> ${entry.workflow} (job "${entry.job}")`)
  .join("; ");
console.log(
  `ok — ${workflows.size} workflows, ${(policy.required ?? []).length} required context(s) uniquely ` +
    `attributable: ${summary}`,
);
