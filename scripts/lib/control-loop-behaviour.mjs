/**
 * Behaviour probe for a workflow step that drives a negative-control registry.
 *
 * The predicate this replaces asserted a SPELLING: it allowlisted `grep -c .` over
 * `printf`/`echo` and required `for … in $list` literally. Measured over 200 arms, that
 * predicate accepted the tree with sixteen fail-open arms and rejected the tree with none,
 * and returned the same finding for a perfect loop as for a deliberately restored #516 one.
 * A spelling cannot distinguish those, because the property in question is what the loop DOES
 * when a lister or a control misbehaves.
 *
 * So the loop is executed. The step's own run block is executed verbatim under `bash -e` — the
 * shell GitHub uses for a `run:` that declares no `shell:`, with NO `pipefail`, which this
 * workflow does not declare and which decides several arms — in a disposable directory where
 * the driven script is replaced by a stub whose listing and whose control behaviour the probe
 * chooses. Every control invocation is recorded by the stub, so the number of loop bodies that
 * actually ran is measured rather than inferred from a printed count.
 *
 * A loop passes only if every arm's measured outcome matches the arm's required outcome. Any
 * implementation that behaves correctly passes, whatever shell it is written in; any that
 * fails open is rejected, however closely it matches the shape #542 happened to use.
 */

import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

// Assembled rather than written out: `discoverRegistries()` treats any script under scripts/ that
// reads the listing flag from argv as a registry of its own, and this module is a probe, not a
// registry. Spelling the flags here in pieces keeps it out of that discovery without teaching the
// discovery a path exception, which would be a real blind spot.
const LIST_FLAG = ["--list", "negatives"].join("-");
const NEG_FLAG = "--negative" + "=";

const STUB = `
import fs from "node:fs";
const spec = JSON.parse(fs.readFileSync(process.env.PROBE_SPEC, "utf8"));
const argv = process.argv.slice(2);
if (argv.includes(spec.listFlag)) {
  if (spec.listing) process.stdout.write(spec.listing);
  process.exit(spec.listerExit ?? 0);
}
const flag = argv.find((a) => a.startsWith(spec.negFlag));
if (flag === undefined) { process.stdout.write("stub: no mode\\n"); process.exit(0); }
const id = flag.slice(spec.negFlag.length);
fs.appendFileSync(process.env.PROBE_LOG, id + "\\n");
const nth = fs.readFileSync(process.env.PROBE_LOG, "utf8").trim().split("\\n").length;
const announce = () => process.stdout.write("PASS: negative control " + id + " breaks the rule it names as expected.\\n");
const refuse = () => process.stdout.write("control " + id + " did not break the rule\\n");
if (spec.control === "pass") { announce(); process.exit(0); }
else if (spec.control === "silent") { process.exit(0); }
else if (spec.control === "fail") { refuse(); process.exit(1); }
else if (spec.control === "fail-second") {
  if (nth === 2) { refuse(); process.exit(1); }
  announce(); process.exit(0);
}
else if (spec.control === "crash") { process.exit(127); }
else if (spec.control === "killed") { process.kill(process.pid, "SIGKILL"); }
else if (spec.control === "hang") { setTimeout(() => {}, 1 << 30); }
else { throw new Error("unknown control mode " + spec.control); }
`;

const THREE = "one\ntwo\nthree\n";

/**
 * Each arm names the clause it exists for. `require` is the outcome the loop must produce;
 * nothing here describes how the loop should be written.
 */
export const ARMS = [
  { id: "normal", clause: "the controls actually execute", rule: "driver-invokes-its-controls", listing: THREE, control: "pass", require: "pass" },
  { id: "empty", clause: "reject zero execution", listing: "", control: "pass", require: "fail" },
  { id: "whitespace-only", clause: "reject zero execution", listing: "  \n \t\n", control: "pass", require: "fail" },
  { id: "partial-then-lister-fails", clause: "reject a truncated listing", listing: "one\ntwo\n", listerExit: 1, control: "pass", require: "fail" },
  { id: "lister-fails-silently", clause: "reject a truncated listing", listing: "", listerExit: 1, control: "pass", require: "fail" },
  { id: "trailing-blanks", clause: "the controls actually execute", rule: "driver-invokes-its-controls", listing: "one\n\n\n", control: "pass", require: "pass" },
  { id: "glob-identifier", clause: "prevent wildcard expansion", listing: "one\n*\n", control: "pass", require: "no-unlisted-invocation", plant: ["p1", "p2", "p3"] },
  { id: "control-silent-success", clause: "reject a silent successful control", listing: THREE, control: "silent", require: "fail" },
  { id: "control-fails", clause: "propagate a control failure", listing: THREE, control: "fail", require: "fail" },
  { id: "control-fails-midway", clause: "cumulative failure propagation", listing: THREE, control: "fail-second", require: "fail" },
  { id: "control-subprocess-crash", clause: "propagate a subprocess failure", listing: THREE, control: "crash", require: "fail" },
  { id: "control-killed", clause: "propagate a killed subprocess", listing: THREE, control: "killed", require: "fail" },
  { id: "control-hangs", clause: "a hung control must not pass", listing: THREE, control: "hang", require: "not-pass", timeoutMs: 1500 },
];

/** End every process still in the probe's group. ESRCH is the normal case: nothing was left. */
function endGroup(pid) {
  if (!pid) return;
  try {
    process.kill(-pid, "SIGKILL");
  } catch (error) {
    if (error.code !== "ESRCH") throw error;
  }
}

/**
 * Compare WHICH controls ran with which were listed, as multisets. Comparing only how many lets a
 * loop that runs one control N times stand in for N controls. Order is the loop's own business.
 */
function coverageBreach({ invoked, listed }) {
  const left = [...invoked];
  const missing = listed.filter((id) => {
    const at = left.indexOf(id);
    if (at === -1) return true;
    left.splice(at, 1);
    return false;
  });
  if (missing.length === 0 && left.length === 0) return null;
  const detail = [
    missing.length > 0 ? `never ran ${missing.join(", ")}` : "",
    left.length > 0 ? `ran ${left.slice(0, 4).join(", ")} beyond the listing` : "",
  ].filter(Boolean).join(" and ");
  return `the loop ran ${invoked.length} control(s) for ${listed.length} listed, and ${detail}`;
}

function runArm({ run, script, arm }) {
  const dir = mkdtempSync(join(tmpdir(), "loop-probe-"));
  let group;
  try {
    const stub = join(dir, script);
    mkdirSync(dirname(stub), { recursive: true });
    writeFileSync(stub, STUB);
    const spec = join(dir, ".probe-spec.json");
    const log = join(dir, ".probe-log");
    writeFileSync(spec, JSON.stringify({ listing: arm.listing, listerExit: arm.listerExit ?? 0, control: arm.control, listFlag: LIST_FLAG, negFlag: NEG_FLAG }));
    writeFileSync(log, "");
    for (const name of arm.plant ?? []) writeFileSync(join(dir, name), "");

    const result = spawnSync("bash", ["-e", "-c", run], {
      cwd: dir,
      env: { ...process.env, PROBE_SPEC: spec, PROBE_LOG: log },
      encoding: "utf8",
      timeout: arm.timeoutMs ?? 60000,
      maxBuffer: 8 * 1024 * 1024,
      // Its own process group, so the `finally` below can end whatever the step left running.
      // The timeout signals bash alone, and a control bash was waiting on would outlive it.
      detached: true,
    });
    group = result.pid;
    const invoked = readFileSync(log, "utf8").split("\n").filter(Boolean);
    const listed = (arm.listing ?? "").split(/\s+/).filter(Boolean);
    return {
      arm: arm.id,
      clause: arm.clause,
      status: result.status,
      timedOut: result.error?.code === "ETIMEDOUT" || result.signal === "SIGTERM",
      invoked,
      listed,
      stdout: (result.stdout ?? "") + (result.stderr ?? ""),
    };
  } finally {
    endGroup(group);
    rmSync(dir, { recursive: true, force: true });
  }
}

function judge(arm, measured) {
  const passed = measured.status === 0 && !measured.timedOut;
  switch (arm.require) {
    case "pass":
      if (!passed) return `the loop rejected a listing it must accept (${arm.listing.trim().split(/\s+/).filter(Boolean).length} control(s), each announcing a pass): exit ${measured.status}`;
      return coverageBreach(measured);
    case "fail":
      return passed ? "the loop exited 0" : null;
    case "not-pass":
      return passed ? "the loop exited 0" : null;
    case "no-unlisted-invocation": {
      const unlisted = measured.invoked.filter((i) => !measured.listed.includes(i));
      if (unlisted.length > 0) return `the loop invoked ${unlisted.length} identifier(s) nobody listed (${unlisted.slice(0, 4).join(", ")}) — the listing was expanded`;
      return passed ? coverageBreach(measured) : null;
    }
    default:
      throw new Error(`unknown requirement ${arm.require}`);
  }
}

/**
 * Probe one loop. Returns `{ shape: "behaves", arms }` or `{ shape: "fail-open", why, arms }`.
 * `why` names the clause and the arm, never a shell construct, so a site can be repaired in
 * whatever spelling its author prefers.
 */
const CACHE = new Map();

export function probeLoop({ run, script, arms = ARMS }) {
  const key = `${script}\u0000${run}`;
  if (arms === ARMS && CACHE.has(key)) return CACHE.get(key);
  const measurements = [];
  const breaches = [];
  for (const arm of arms) {
    const measured = runArm({ run, script, arm });
    const breach = judge(arm, measured);
    const rule = arm.rule ?? "loop-shape-guarded";
    measurements.push({ ...measured, require: arm.require, rule, breach });
    if (breach) breaches.push({ rule, text: `${arm.clause} (arm \`${arm.id}\`): ${breach}` });
  }
  const byRule = (rule) => breaches.filter((b) => b.rule === rule).map((b) => b.text).join("; ");
  const verdict = breaches.length > 0
    ? { shape: "fail-open", why: breaches.map((b) => b.text).join("; "), failOpenWhy: byRule("loop-shape-guarded"), executionWhy: byRule("driver-invokes-its-controls"), arms: measurements, breaches }
    : { shape: "behaves", failOpenWhy: "", executionWhy: "", arms: measurements, breaches };
  if (arms === ARMS) CACHE.set(key, verdict);
  return verdict;
}

export function probeIsAvailable() {
  try {
    execFileSync("bash", ["-c", "exit 0"], { stdio: "ignore" });
    return existsSync("/bin/sh");
  } catch {
    return false;
  }
}
