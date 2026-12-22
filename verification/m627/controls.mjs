import { assess } from "./ci-evidence.mjs";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const original = readFileSync(process.argv[2], "utf8");
const repository = resolve(process.argv[3] || process.cwd());
const evidence = resolve(process.argv[4] || "/tmp/kx-ci-evidence-controls");
mkdirSync(evidence, { recursive: true });
const baseline = () => assess(JSON.parse(original), repository);
if (baseline().failures.length) throw new Error("Baseline does not pass");
const cases = [
  [
    "missing-stack-dependency",
    (x) =>
      (x.expected.dependencies = ["1bf09c7738fa46b4f0e0caba493ea0c54e9ca1a2"]),
    "DEPENDENCY_NOT_CONTAINED",
  ],
  [
    "failed-final-build-step",
    (x) =>
      (x.job.steps.find((s) => s.name === "Build site").conclusion = "failure"),
    "REQUIRED_STEP_NOT_SUCCESS:Build site",
  ],
  [
    "skipped-required-check",
    (x) => (x.check.conclusion = "skipped"),
    "REQUIRED_CHECK_NOT_SUCCESS",
  ],
  [
    "wrong-commit",
    (x) => (x.check.head_sha = "1bf09c7738fa46b4f0e0caba493ea0c54e9ca1a2"),
    "WRONG_COMMIT",
  ],
  [
    "specialized-success-general-failure",
    (x) => {
      x.specialized = { name: "axe", conclusion: "success" };
      x.check.conclusion = "failure";
      x.run.conclusion = "failure";
      x.job.conclusion = "failure";
    },
    "REQUIRED_CHECK_NOT_SUCCESS",
  ],
  [
    "native-build-name-collision",
    (x) => (x.run.path = ".github/workflows/native-swiftui.yml"),
    "PRIMARY_WORKFLOW_MISSING",
  ],
  ["old-run-attempt", (x) => x.run.run_attempt++, "WRONG_RUN_ATTEMPT"],
];
const results = [];
for (const [id, mutate, expected] of cases) {
  const input = JSON.parse(original);
  mutate(input);
  const result = assess(input, repository);
  if (!result.failures.includes(expected))
    throw new Error(`${id}: intended rejection absent`);
  const restored = baseline();
  if (
    restored.failures.length ||
    readFileSync(process.argv[2], "utf8") !== original
  )
    throw new Error("Baseline restoration failed");
  writeFileSync(
    resolve(evidence, `${id}.json`),
    JSON.stringify(
      { label: "SYNTHETIC LOCAL INPUT FAULT; NOT A HOSTED RUN", input, result },
      null,
      2,
    ),
  );
  results.push({ id, expected, result, restored });
}
writeFileSync(
  resolve(evidence, "results.json"),
  JSON.stringify(results, null, 2),
);
console.log(
  `PASS: ${results.length} local evidence-procedure controls; unmodified authoritative baseline restored after each`,
);
