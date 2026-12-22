/**
 * ci-check-identity-negative-controls.mjs — prove `check:ci-check-identity` actually fails.
 *
 *   node scripts/ci-check-identity-negative-controls.mjs
 *
 * The gate it exercises was written for a defect that had been green for the life of this repository: four
 * workflows declared a job named `build`, and branch protection required a context called `build`, so a
 * specialised native job could satisfy the primary build's required check. A gate introduced to close a
 * silent hole has to be seen failing, so this restores one defect at a time — including the exact
 * historical one — runs the real command, and asserts both the non-zero exit and the message. A gate that
 * fails with the wrong message sends the next person to the wrong file.
 *
 * It edits the working tree and restores it in a `finally`, verifying byte-for-byte, and refuses to start
 * if any file it touches is already dirty, so an interrupted run cannot be mistaken for an edit.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const TARGETS = {
  policy: ".github/required-checks.json",
  ci: ".github/workflows/ci.yml",
  compose: ".github/workflows/native-compose.yml",
};
const absolute = Object.fromEntries(Object.entries(TARGETS).map(([k, p]) => [k, `${root}/${p}`]));
const original = Object.fromEntries(Object.entries(absolute).map(([k, p]) => [k, readFileSync(p, "utf8")]));

const dirty = execFileSync("git", ["status", "--porcelain", "--", ...Object.values(TARGETS)], {
  cwd: root,
  encoding: "utf8",
}).trim();
if (dirty) {
  console.error(`Refusing to start: these files are already modified, so a restore could not be trusted.\n${dirty}`);
  process.exit(2);
}

const write = (key, contents) => writeFileSync(absolute[key], contents);

function runGate() {
  try {
    return {
      code: 0,
      output: execFileSync("node", ["scripts/check-ci-check-identity.mjs"], {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }),
    };
  } catch (err) {
    return { code: err.status ?? 1, output: `${err.stdout ?? ""}${err.stderr ?? ""}` };
  }
}

const policyObject = () => JSON.parse(original.policy);
const writePolicy = (mutate) => {
  const policy = policyObject();
  mutate(policy);
  write("policy", JSON.stringify(policy, null, 2) + "\n");
};

const CONTROLS = [
  {
    // THE historical defect, restored verbatim: native-compose.yml's job called `build` again.
    rule: "the original collision — a specialised native job named `build` — fails, and names the fix",
    expect:
      /Required check "build" is declared by 2 workflows: \.github\/workflows\/ci\.yml \(job "build"\), \.github\/workflows\/native-compose\.yml \(job "build"\)[\s\S]*Give the specialised jobs distinct names/,
    edit: () => write("compose", original.compose.replace("\n  compose-build:\n", "\n  build:\n")),
  },
  {
    rule: "a required context that no workflow declares fails, rather than passing vacuously",
    expect: /Required check "build" is declared by no workflow[\s\S]*every pull request is blocked/,
    edit: () => write("ci", original.ci.replace("\n  build:\n", "\n  renamed-build:\n")),
  },
  {
    // The context still resolves to exactly one job, so the uniqueness rule is satisfied — and the
    // required build is a native one. Uniqueness alone is not attribution; the policy has to name the
    // workflow too.
    rule: "a uniquely-named required check owned by the wrong workflow fails against the recorded policy",
    edit: () => {
      write("ci", original.ci.replace("\n  build:\n", "\n  renamed-build:\n"));
      write("compose", original.compose.replace("\n  compose-build:\n", "\n  build:\n"));
    },
    expect:
      /Required check "build" resolves to \.github\/workflows\/native-compose\.yml \(job "build"\), but \.github\/required-checks\.json records \.github\/workflows\/ci\.yml \(job "build"\)/,
  },
  {
    // A skipped required job satisfies branch protection. This is the collision's twin.
    rule: "a conditional required job fails, because a skipped job still satisfies protection",
    expect:
      /job "build" carries `if: \$\{\{ github\.actor != 'dependabot\[bot\]' \}\}`[\s\S]*a condition\s+here is a way for the required build to pass without building/,
    edit: () =>
      write(
        "ci",
        original.ci.replace("\n  build:\n    runs-on:", "\n  build:\n    if: ${{ github.actor != 'dependabot[bot]' }}\n    runs-on:"),
      ),
  },
  {
    rule: "a required job that reports success over a failed build fails",
    expect: /job "build" sets `continue-on-error`[\s\S]*report success over a failed build/,
    edit: () => write("ci", original.ci.replace("\n  build:\n    runs-on:", "\n  build:\n    continue-on-error: true\n    runs-on:")),
  },
  {
    // The primary build is the one gate that may not be path-filtered; the specialised ones still may.
    rule: "a path-filtered primary build fails, because it stops registering on the pull requests it judges",
    expect:
      /the `pull_request` trigger carries `paths`[\s\S]*does not register on the pull\s+requests it was meant to judge/,
    edit: () =>
      write("ci", original.ci.replace("  pull_request:\n    branches: [main]", '  pull_request:\n    branches: [main]\n    paths:\n      - "packages/**"')),
  },
  {
    rule: "a pull_request trigger that no longer covers the protected branch fails",
    expect: /the `pull_request` trigger covers \["release"\], which does not\s+include the protected branch "main"/,
    edit: () => write("ci", original.ci.replace("  pull_request:\n    branches: [main]", "  pull_request:\n    branches: [release]")),
  },
  {
    rule: "a substantive step that has gone missing fails, naming the step",
    expect: /declares the step "Build site" 0 times;[\s\S]*green about less than it was/,
    edit: () => write("ci", original.ci.replace("      - name: Build site\n", "      - name: Build the site\n")),
  },
  {
    rule: "a substantive step whose failure would not reach the required check fails",
    expect: /step "Lint" sets `continue-on-error`, so its failure would not reach the\s+required check "build"/,
    edit: () => write("ci", original.ci.replace("      - name: Lint\n", "      - name: Lint\n        continue-on-error: true\n")),
  },
  {
    rule: "a conditional substantive step fails, because it can skip while the job passes",
    expect: /step "Install" carries `if: \$\{\{ runner\.os == 'Linux' \}\}`[\s\S]*a conditional step can skip while the job passes/,
    edit: () => write("ci", original.ci.replace("      - name: Install\n", "      - name: Install\n        if: ${{ runner.os == 'Linux' }}\n")),
  },
  {
    rule: "a new duplicate job name that nobody wrote down fails",
    expect: /The job name "readiness" is declared by 2 workflows[\s\S]*write the duplicate down with the reason it is tolerable/,
    edit: () => write("compose", original.compose.replace("\n  compose-build:\n", "\n  readiness:\n")),
  },
  {
    rule: "a required context listed as a tolerated duplicate fails",
    expect: /"build" is a required context AND is listed in `knownDuplicateJobNames`/,
    edit: () => writePolicy((policy) => (policy.knownDuplicateJobNames.build = "pretend this is fine")),
  },
  {
    // An exception register that outlives its defect is worse than none: it reads as live debt.
    rule: "a stale duplicate exception fails, rather than sitting in the register forever",
    expect:
      /"flutter-build" is recorded as a known duplicate, but it is no longer declared by two or\s+more workflows\. Remove the entry/,
    edit: () => writePolicy((policy) => (policy.knownDuplicateJobNames["flutter-build"] = "left behind by a rename")),
  },
];

let failures = 0;
try {
  const baseline = runGate();
  if (baseline.code !== 0) {
    console.error(`The gate does not pass on an unmodified tree, so no control below means anything:\n${baseline.output}`);
    process.exit(2);
  }
  console.log("baseline: check:ci-check-identity passes on the unmodified tree");

  for (const control of CONTROLS) {
    for (const key of Object.keys(TARGETS)) write(key, original[key]);
    control.edit();
    const { code, output } = runGate();
    const caught = code !== 0 && control.expect.test(output);
    if (!caught) {
      failures += 1;
      console.error(`FAIL  ${control.rule}`);
      console.error(`      exit ${code}; output:\n${output.replace(/^/gm, "        ")}`);
    } else {
      console.log(`ok    ${control.rule}`);
    }
  }
} finally {
  for (const key of Object.keys(TARGETS)) write(key, original[key]);
  for (const [key, path] of Object.entries(absolute)) {
    if (readFileSync(path, "utf8") !== original[key]) {
      console.error(`RESTORE FAILED for ${TARGETS[key]} — restore it from git before doing anything else.`);
      process.exitCode = 2;
    }
  }
}

if (failures) {
  console.error(`\n${failures} of ${CONTROLS.length} controls were not caught by check:ci-check-identity.`);
  process.exit(1);
}
if (process.exitCode === 2) process.exit(2);
console.log(`\nall ${CONTROLS.length} controls caught; working tree restored byte-for-byte`);
