import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { assessCurrentMain } from "./freshness.mjs";
import { assess } from "../m627/ci-evidence.mjs";

const repository = process.argv[2] || process.cwd();
const baseline = JSON.parse(readFileSync(process.argv[3], "utf8"));
baseline.expected.currentMain = baseline.expected.head;
if (assessCurrentMain(baseline, repository).failures.length)
  throw new Error("Current main baseline failed");

// This is a labelled synthetic metadata fixture, NOT a historical hosted run.
// Both commits and their ancestry are real Git objects.
const stale = structuredClone(baseline);
const oldHead = "7dcd74c3f6480c3a6fed946f41d573f98b000a5d";
stale.expected.head = oldHead;
stale.expected.tree = execFileSync("git", ["rev-parse", `${oldHead}^{tree}`], {
  cwd: repository,
  encoding: "utf8",
}).trim();
for (const key of ["check", "run", "job"]) stale[key].head_sha = oldHead;
const results = [
  {
    label: "current-main baseline",
    result: assessCurrentMain(baseline, repository),
  },
  {
    label: "stale-base synthetic input",
    result: assessCurrentMain(stale, repository),
  },
  {
    label: "guard-removal control (M6.27 metadata-only assessor)",
    result: assess(stale, repository),
  },
  {
    label: "restored current-main baseline",
    result: assessCurrentMain(baseline, repository),
  },
];
if (results[1].result.failures.join() !== "OUTDATED_OR_UNRELATED_BASE")
  throw new Error("Stale base was not rejected");
if (results[2].result.failures.length)
  throw new Error("Control did not isolate the missing freshness condition");
if (results[3].result.failures.length)
  throw new Error("Restored baseline failed");
writeFileSync(
  process.argv[4],
  JSON.stringify(
    {
      evidenceClass:
        "LOCAL SYNTHETIC METADATA CASES WITH REAL GIT ANCESTRY; NOT HOSTED CI",
      results,
    },
    null,
    2,
  ),
);
console.log(
  "PASS: current-main positive, stale-base rejection, effective guard-removal control, restored positive",
);
