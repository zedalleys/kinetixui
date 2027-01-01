/**
 * RENAMED in M5.85. This gate shipped as `check-ci-admission-contract.mjs` on a branch that
 * diverged before #708, and a DIFFERENT gate of the same filename arrived on another branch:
 * `23740fcc`'s admission contract, which asks whether the job answering to a required check name
 * is the right job and is reported at all. The two contracts are disjoint — that one is about
 * triggers and attribution, this one about whether a required substantive command can fail its
 * step at all — and composing them by filename would have deleted one of them outright. They now
 * carry separate names and are invoked separately.
 *
 * check-ci-command-integrity.mjs — M5.80 successor to the M5.78/M5.79 guard
 * (sha256 23ab7e54569dd09c5b9867144baca511e6ff08f770a21fca3fe365572f2d8449).
 *
 * M6.47 verified that guard independently and returned FAIL. The three original regressions are
 * rejected correctly and that behaviour is preserved verbatim. Four further invalid states passed,
 * and one valid state was rejected:
 *
 *   FALSE GREEN   a required step carrying `if: false` — never looked at a step's own condition
 *   FALSE GREEN   `pnpm lint --help` — `startsWith(cmd + " ")` accepted any suffix
 *   FALSE GREEN   `pnpm lint || :` — the shadow test knew `|| true` and not `|| :`
 *   FALSE GREEN   `branches: [main, "!main"]` — `includes("main")` is blind to a later negation
 *   FALSE REJECT  `run: "pnpm lint"` — a quoted YAML scalar kept its quotes and matched nothing
 *
 * The correction is to DECLARE the supported syntax and give each declared form its real meaning,
 * rather than widen a regex until the cases stop firing:
 *
 *   a required command is matched after YAML scalar quoting is removed, and must be the WHOLE
 *   command — the real ci.yml invokes every one of them bare, so exactness costs no valid form;
 *   its exit status must not be discarded by any of `|| true`, `|| :`, `|| exit 0`, a leading
 *   `true`/`:`, or a trailing `; true`;
 *   its step must be unconditional — no `if:`, or one of the always-true forms;
 *   and a branch filter is evaluated the way GitHub evaluates it, in order, last match winning,
 *   so a negation that excludes `main` is seen.
 *
 * This guard reads ci.yml only. It is a second opinion on one workflow, not hosted admission and
 * not coverage of the other twelve.
 *
 * WHY THERE IS A SUCCESSOR
 *
 * The recovered guard at 1a7fb064 reports admission holds, exit 0, against three real regressions
 * that Codex produced independently (M645-CI-01):
 *
 *   1. `pnpm lint` replaced with `echo skipped lint`  — a substantive command silently neutered
 *   2. both main branch filters changed to `does-not-exist` — the workflow stops running on main
 *   3. the pull_request lifecycle restricted to `types: [opened]` — later pushes are not re-checked
 *
 * Each is a workflow that still parses, still has the right job name, and still reports success.
 * A guard that reads structure without reading INTENT cannot tell them from the real thing, and a
 * required check whose name still matches is exactly how a neutered workflow passes review.
 *
 * So this guard asserts three things the regressions each break:
 *
 *   DESTINATION — the workflows that gate `main` actually name `main` in their branch filters.
 *   LIFECYCLE   — a pull_request trigger covers the events after `opened`, so a later push is
 *                 re-checked. A workflow that only runs on `opened` is a check that stops checking.
 *   SUBSTANCE   — each required command is really invoked, not shadowed by an echo, a `true`, a
 *                 `|| true`, or a `continue-on-error` step.
 *
 * Globstar semantics in path filters are accepted as they stand; this guard does not narrow them.
 *
 * It is deliberately a SECOND opinion, not a replacement for the workflows' own checks, and it does
 * not use a same-name check as proof of itself.
 *
 * M5.81 SUCCESSOR — three further findings (M6.48), all independently reproduced before correction:
 *
 *   FALSE GREEN   `jobs.build.if: false` — the guard read a STEP's condition but never a JOB's,
 *                 so the whole primary job could be switched off and admission still held.
 *   FALSE GREEN   substantive steps moved to an unrelated `verification` job, with `build` left
 *                 holding only an echo — the guard searched the file, not the protected job, so
 *                 a required command satisfied the contract wherever it happened to live.
 *   FALSE GREEN   `set +e` ahead of `pnpm lint` inside the same run block — whole-line command
 *                 presence is not enough when the shell has been told to ignore failures. The
 *                 default shell for `run:` is `bash -e {0}`; `set +e` cancels exactly that.
 *
 * The corrections are correspondingly narrow. The guard now attributes every run line to the job
 * that owns it, requires the contract's required commands to live in the DECLARED primary job and
 * that job to be unconditional, and reads `set +e` / `set -e` within a run block as what they are.
 * No existing assertion was weakened: every form the M5.80 successor rejected still rejects, and
 * every valid form it accepted still passes. This remains a second opinion on ci.yml alone — it
 * says nothing about the other twelve workflows, native build-name collisions, or hosted execution.
 *
 *   node check-ci-admission-contract.mjs [repoRoot]
 */
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";

const root = process.argv[2] ?? process.cwd();
const dir = path.join(root, ".github/workflows");

/** Workflows that gate main, and the commands each must really run. */
const CONTRACT = {
  "ci.yml": {
    gatesMain: true,
    // The job that the branch protection requires. A required command that runs in some OTHER
    // job is not protected by it, so naming the job is part of the contract, not an assumption.
    primaryJob: "build",
    requires: ["pnpm install --frozen-lockfile", "pnpm lint", "pnpm check:release-notes"],
  },
};

const errors = [];
const checked = [];

/** A shell form that throws the command's exit status away. `|| true` was known; `|| :` is the
 *  same thing spelled with the shell's null command, and so are `|| exit 0` and a trailing `; true`. */
const DISCARDS_EXIT = [
  /\|\|\s*true\s*$/, /\|\|\s*:\s*$/, /\|\|\s*exit\s+0\s*$/,
  /;\s*true\s*$/, /;\s*:\s*$/, /;\s*exit\s+0\s*$/,
  /^true\b/, /^:\s/,
];

/** `# ...` after a command does not change what runs, but it does change string equality. */
function stripTrailingComment(s) {
  return s.replace(/\s+#.*$/, "").trim();
}

/** GitHub branch-filter globs, as much of them as a destination test needs: `*` does not cross `/`,
 *  `**` does, `?` is one character. Anything else is matched literally. */
function matchesBranch(pattern, branch) {
  const rx = pattern
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*/g, "\u0000")
    .replace(/\*/g, "[^/]*")
    .replace(/\u0000/g, ".*")
    .replace(/\?/g, "[^/]");
  return new RegExp(`^${rx}$`).test(branch);
}

/** A YAML single- or double-quoted scalar carries quotes that are not part of the command.
 *  `run: "pnpm lint"` runs `pnpm lint`. Unquote before matching, or a legal workflow is rejected. */
function unquoteScalar(s) {
  const t = s.trim();
  if (t.length >= 2 && t[0] === '"' && t[t.length - 1] === '"') {
    return t.slice(1, -1).replace(/\\(["\\])/g, "$1").trim();
  }
  if (t.length >= 2 && t[0] === "'" && t[t.length - 1] === "'") {
    return t.slice(1, -1).replace(/''/g, "'").trim();
  }
  return t;
}

/** An `if:` that always holds. Anything else makes the step conditional, and a required command
 *  that may not run is not a required command. `false` is only the most honest of these. */
const ALWAYS_TRUE_IF = new Set(["always()", "success()", "true", "${{ true }}", "${{ always() }}", "${{ success() }}"]);

/** `set +e` turns OFF the failure propagation the default `bash -e {0}` shell provides; `set -e`
 *  turns it back on. Within one run block these are sequential, so a required command is protected
 *  only if errexit is on at the line it occupies. */
const SET_ERREXIT_OFF = /^set\s+(\+e\b|\+o\s+errexit\b|-\s*\+e\b)/;
/** A step may replace the shell. GitHub's own `shell: bash` keyword still means
 *  `bash --noprofile --norc -eo pipefail {0}`, so errexit stays ON — only a CUSTOM template,
 *  recognised by the `{0}` placeholder, drops those implicit flags. `shell: bash {0}` therefore
 *  runs without errexit: a failing first command is discarded and the step's status comes from
 *  the LAST command, which is why a trailing `echo` turns a failing lint into a green step.
 *  https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstepsshell */
const CUSTOM_SHELL_TEMPLATE = /^(?:bash|sh)\b(.*)\{0\}/;
function templateKeepsErrexit(shell) {
  if (shell === null || shell === undefined) return true;      // default shell: `bash -e {0}`
  const m = CUSTOM_SHELL_TEMPLATE.exec(shell.trim());
  if (!m) return true;                                        // a keyword such as `bash`, not a template
  return /(^|\s)-[A-Za-z]*e[A-Za-z]*(\s|$)|-o\s+errexit\b/.test(m[1]);
}
const SET_ERREXIT_ON = /^set\s+(-e\b|-o\s+errexit\b|-eu?x?o?\b)/;

/** The `shell:` a step actually runs under is not only the one written in the step. GitHub resolves
 *  it step > job `defaults.run.shell` > workflow `defaults.run.shell` > the platform default, and
 *  applies a default to every step that does not override it.
 *  https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#defaultsrun
 *
 *  The predecessor read `shell:` only inside a step, so `jobs.<id>.defaults.run.shell: bash {0}`
 *  and the workflow-level spelling of the same thing were invisible: every step inherited a shell
 *  with no errexit, each step's run lines were judged under the default `bash -e {0}`, and a job
 *  whose failing command is followed by a successful `echo` was admitted. Both spellings are valid
 *  YAML and both returned 0. A default that reaches every step is the widest version of the defect
 *  the step-local check already existed to catch, so it is resolved here before any line is judged.
 *
 *  Returns { workflow, byJob }, each value the shell template as written, or null where none is
 *  declared — null meaning the platform default, which keeps errexit. */
function defaultShells(text) {
  const lines = text.split("\n");
  let workflow = null;
  const byJob = new Map();
  let job = null, jobIndent = -1, inJobs = false, jobsIndent = -1;
  // Where a `defaults:` block was opened, and whose it is. -1 when not inside one.
  let defIndent = -1, defOwner = null, runIndent = -1;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim() === "") continue;
    const ind = (raw.match(/^\s*/) ?? [""])[0].length;
    const isItem = /^\s*-\s/.test(raw);

    const jobsHdr = /^(\s*)jobs:\s*$/.exec(raw);
    if (jobsHdr) { inJobs = true; jobsIndent = jobsHdr[1].length; job = null; jobIndent = -1; defIndent = -1; defOwner = null; runIndent = -1; continue; }
    if (inJobs && !isItem && ind <= jobsIndent) { inJobs = false; job = null; jobIndent = -1; }
    if (inJobs && !isItem) {
      const key = /^(\s*)([A-Za-z_][A-Za-z0-9_-]*):\s*$/.exec(raw);
      if (key && (jobIndent === -1 ? key[1].length > jobsIndent : key[1].length === jobIndent)) {
        job = key[2]; jobIndent = key[1].length; defIndent = -1; defOwner = null; runIndent = -1;
        continue;
      }
    }
    // A `defaults:` block ends where the indent returns to its own level or shallower.
    if (defIndent !== -1 && ind <= defIndent) { defIndent = -1; defOwner = null; runIndent = -1; }

    const def = /^(\s*)defaults:\s*$/.exec(raw);
    if (def) {
      // Whose defaults these are is decided by where they sit, not by the order of the file:
      // inside a job when a job is open and the block is indented past it, otherwise the workflow's.
      defIndent = def[1].length;
      defOwner = (inJobs && job !== null && defIndent > jobIndent) ? job : "__workflow__";
      runIndent = -1;
      continue;
    }
    if (defIndent === -1) continue;
    const run = /^(\s*)run:\s*$/.exec(raw);
    if (run && run[1].length > defIndent) { runIndent = run[1].length; continue; }
    if (runIndent === -1 || ind <= runIndent) continue;
    const sh = /^\s*shell:\s*(.*)$/.exec(raw);
    if (!sh) continue;
    const value = unquoteScalar(sh[1]);
    if (defOwner === "__workflow__") workflow = value;
    else if (defOwner !== null) byJob.set(defOwner, value);
  }
  return { workflow, byJob };
}

/** A step's `run:` body, flattened. Each line carries the step condition that governs it, the job
 *  that owns it, that job's own condition, and whether the shell's errexit was on where it sits. */
function runLines(text) {
  const out = [];
  const lines = text.split("\n");
  const DEFAULT_SHELLS = defaultShells(text);
  // Pass 1 walks the file to learn each step's shell; pass 2 walks it again and judges the run
  // lines with it. Two passes over the SAME loop rather than a second step-boundary parser, so
  // the two cannot drift apart about where a step begins.
  const shellByStep = new Map();
  // `if:` is a mapping key like `shell:`, so it governs its step or job from either side of the
  // body it skips. Read as the scan passed it, an `if: false` written after `run:` (or after
  // `steps:`, for a job) arrived too late and the commands it skips were admitted. Both are
  // collected in pass 1, at the key's own column: text inside a script body, or a key nested under
  // `with:`, is not a condition and must neither create one nor overwrite the real one.
  const ifByStep = new Map();
  const ifByJob = new Map();
  for (const collecting of [true, false]) {
  // walk steps so a `run:` line is attributed to the `if:` of the step it belongs to, AND to the
  // job that owns it — a required command in an unrelated job is not covered by the protection
  // that names the primary one
  let stepIf = null, stepIndent = -1, stepKeyCol = -1, stepLine = 0, stepShell = null;
  let job = null, jobIf = null, jobIndent = -1, jobKeyCol = -1, jobLine = 0, inJobs = false, jobsIndent = -1;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim() === "") continue;
    const ind = (raw.match(/^\s*/) ?? [""])[0].length;
    const isItem = /^\s*-\s/.test(raw);

    // ---- job tracking
    const jobsHdr = /^(\s*)jobs:\s*$/.exec(raw);
    if (jobsHdr) { inJobs = true; jobsIndent = jobsHdr[1].length; job = null; jobIf = null; jobIndent = -1; continue; }
    if (inJobs && !isItem && ind <= jobsIndent) { inJobs = false; job = null; jobIf = null; jobIndent = -1; }
    if (inJobs && !isItem) {
      const key = /^(\s*)([A-Za-z_][A-Za-z0-9_-]*):\s*$/.exec(raw);
      if (key && (jobIndent === -1 ? key[1].length > jobsIndent : key[1].length === jobIndent)) {
        job = key[2]; jobIndent = key[1].length; jobKeyCol = -1; jobLine = i + 1;
        jobIf = ifByJob.get(job) ?? null;
        stepIf = null; stepIndent = -1; stepShell = null;
        continue;
      }
    }

    // The column a key sits in: past the `- ` when the key shares the item's line.
    const keyCol = (raw.match(/^\s*(?:-\s+)?/) ?? [""])[0].length;
    if (job !== null && jobKeyCol === -1 && !isItem) jobKeyCol = ind;

    if (isItem && (stepIndent === -1 || ind <= stepIndent)) {
      stepShell = null; stepIndent = ind; stepKeyCol = keyCol; stepLine = i + 1;
      stepIf = ifByStep.get(stepLine) ?? null;
    }
    else if (!isItem && stepIndent !== -1 && ind <= stepIndent) { stepIf = null; stepShell = null; stepIndent = -1; }

    // `shell:` governs the WHOLE step it sits in, whichever side of `run:` it is written on —
    // YAML mapping keys are unordered, and GitHub applies the step's shell to the step's script
    // either way. The predecessor read the key as the scan passed it, so a template written AFTER
    // its `run:` block had already lost: the run lines were judged under the default shell and a
    // step with no failure propagation was admitted. The step's shell is now resolved in a first
    // pass over the whole step, before any of its run lines are judged (see `shellByStep`).
    const sh = /^\s*(?:-\s+)?shell:\s*(.*)$/.exec(raw);
    if (sh && stepIndent !== -1 && keyCol === stepKeyCol) {
      stepShell = unquoteScalar(sh[1]);
      if (collecting) shellByStep.set(stepLine, stepShell);
    }
    // A step that declares no shell of its own must not inherit the previous step's: each step is
    // judged under the shell it actually runs with, the default included.
    const ownShell = collecting ? stepShell : (shellByStep.has(stepLine) ? shellByStep.get(stepLine) : stepShell);
    // step > job defaults > workflow defaults > platform default (null).
    let effShell, effShellFrom;
    if (ownShell !== null && ownShell !== undefined) { effShell = ownShell; effShellFrom = "set on the step"; }
    else if (job !== null && DEFAULT_SHELLS.byJob.has(job)) { effShell = DEFAULT_SHELLS.byJob.get(job); effShellFrom = `inherited from \`jobs.${job}.defaults.run.shell\``; }
    else if (DEFAULT_SHELLS.workflow !== null) { effShell = DEFAULT_SHELLS.workflow; effShellFrom = "inherited from the workflow's `defaults.run.shell`"; }
    else { effShell = null; effShellFrom = "the platform default"; }
    const cond = /^\s*(?:-\s+)?if:\s*(.*)$/.exec(raw);
    if (cond && collecting) {
      if (stepIndent !== -1) { if (keyCol === stepKeyCol) ifByStep.set(stepLine, unquoteScalar(cond[1])); }
      else if (job !== null && ind === jobKeyCol) ifByJob.set(job, unquoteScalar(cond[1]));
    }

    const m = /^\s*(?:-\s+)?run:\s*(\|[-+]?|>[-+]?)?\s*(.*)$/.exec(raw);
    if (!m) continue;
    if (m[1]) {
      const indent = ind;
      let errexit = templateKeepsErrexit(effShell); // default shell for run: is `bash -e {0}`
      for (let j = i + 1; j < lines.length; j++) {
        const li = (lines[j].match(/^\s*/) ?? [""])[0].length;
        if (lines[j].trim() === "") continue;
        if (li <= indent) break;
        const body = lines[j].trim();
        if (SET_ERREXIT_OFF.test(body)) { errexit = false; continue; }
        if (SET_ERREXIT_ON.test(body)) { errexit = true; continue; }
        if (!collecting) out.push({ line: j + 1, text: body, stepIf, stepLine, job, jobIf, jobLine, errexit, shell: effShell, shellFrom: effShellFrom });
      }
    } else if (m[2] && !collecting) out.push({ line: i + 1, text: unquoteScalar(m[2]), stepIf, stepLine, job, jobIf, jobLine, errexit: templateKeepsErrexit(effShell), shell: effShell, shellFrom: effShellFrom });
  }
  }
  return out;
}

/** Every job's own `if:` and `needs:`, keyed by job name. `needs` is written either as a scalar
 *  (`needs: setup`) or as a list, in block or flow form; all three are read here. */
function jobGraph(text) {
  const jobs = new Map();
  const lines = text.split("\n");
  let job = null, jobIndent = -1, inJobs = false, jobsIndent = -1;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim() === "") continue;
    const ind = (raw.match(/^\s*/) ?? [""])[0].length;
    const isItem = /^\s*-\s/.test(raw);
    const jobsHdr = /^(\s*)jobs:\s*$/.exec(raw);
    if (jobsHdr) { inJobs = true; jobsIndent = jobsHdr[1].length; job = null; jobIndent = -1; continue; }
    if (inJobs && !isItem && ind <= jobsIndent) { inJobs = false; job = null; jobIndent = -1; }
    if (!inJobs) continue;
    if (!isItem) {
      const key = /^(\s*)([A-Za-z_][A-Za-z0-9_-]*):\s*(.*)$/.exec(raw);
      if (key && key[3].trim() === "" && (jobIndent === -1 ? key[1].length > jobsIndent : key[1].length === jobIndent)) {
        job = key[2]; jobIndent = key[1].length;
        jobs.set(job, { name: job, line: i + 1, ifExpr: null, needs: [] });
        continue;
      }
    }
    if (!job) continue;
    const rec = jobs.get(job);
    // Only keys at the job's own level describe the job; the indent tests below keep an `if:` inside
    // a step out. The scan does not stop at `steps:`, because a job key may be written after it.
    const cond = /^\s*if:\s*(.*)$/.exec(raw);
    if (cond && ind === jobIndent + 2) rec.ifExpr = unquoteScalar(cond[1]);
    const needs = /^\s*needs:\s*(.*)$/.exec(raw);
    if (needs && ind === jobIndent + 2) {
      const v = needs[1].trim();
      if (v === "") {                                   // block list on the following lines
        for (let j = i + 1; j < lines.length; j++) {
          if (lines[j].trim() === "") continue;
          const item = /^\s*-\s*(.+)$/.exec(lines[j]);
          if (!item) break;
          rec.needs.push(unquoteScalar(item[1]).trim());
        }
      } else if (v.startsWith("[")) {
        rec.needs.push(...v.replace(/^\[|\]$/g, "").split(",").map((s) => unquoteScalar(s.trim())).filter(Boolean));
      } else rec.needs.push(unquoteScalar(v));
    }
  }
  return jobs;
}

/** Why the primary job never runs, following `needs:` — or null when nothing blocks it.
 *  GitHub skips a job whose prerequisite was skipped, and a skipped job's required check never
 *  reports success. Only an overriding condition on the dependent job itself (`always()`,
 *  `!cancelled()`) makes it run anyway, so a job with no such condition inherits the skip.
 *  https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idneeds */
const OVERRIDES_SKIPPED_NEEDS = /always\(\)|!\s*cancelled\(\)|!\s*failure\(\)/;
function skippedThroughNeeds(jobs, name, seen = new Set()) {
  const job = jobs.get(name);
  if (!job || seen.has(name)) return null;
  seen.add(name);
  for (const dep of job.needs) {
    const prereq = jobs.get(dep);
    if (!prereq) continue;                              // a name no job defines: a different defect
    const never = prereq.ifExpr !== null && prereq.ifExpr !== undefined && !ALWAYS_TRUE_IF.has(prereq.ifExpr);
    const inherited = skippedThroughNeeds(jobs, dep, seen);
    if (never || inherited) {
      if (job.ifExpr && OVERRIDES_SKIPPED_NEEDS.test(job.ifExpr)) continue;
      return { job: job.name, line: job.line, prereq: dep, prereqLine: prereq.line,
        prereqIf: prereq.ifExpr, via: inherited ? inherited.prereq : null };
    }
  }
  return null;
}

/** The `branches:` lists under on.push and on.pull_request, as written. */
function branchFilters(text) {
  const found = [];
  const re = /^(\s*)(push|pull_request):\s*$/gm;
  let m;
  while ((m = re.exec(text))) {
    const indent = m[1].length;
    const rest = text.slice(m.index + m[0].length).split("\n");
    for (const line of rest) {
      if (line.trim() === "") continue;
      const li = (line.match(/^\s*/) ?? [""])[0].length;
      if (li <= indent) break;
      const b = /^\s*branches:\s*\[([^\]]*)\]/.exec(line);
      if (b) found.push({ trigger: m[2], branches: b[1].split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter((s) => s !== "") });
      const t = /^\s*types:\s*\[([^\]]*)\]/.exec(line);
      if (t) found.push({ trigger: m[2], types: t[1].split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")) });
    }
  }
  return found;
}

/** The file with its comment-only lines emptied, line numbers unchanged. The readers in this file tell
 *  structure from indentation, and a YAML comment may sit at any indentation: one deeper than a job's
 *  keys was taken for the key column, and one shallower ended the step or job being read, so an
 *  `if: false` beside it was lost. Removed once, here, so no reader has to know about comments.
 *  Inside a block scalar `#` belongs to the script, so those lines stay as written. */
function withoutComments(text) {
  let bodyOf = -1;                                      // key column of the block scalar being read
  return text.split("\n").map((raw) => {
    if (raw.trim() === "") return raw;
    const ind = (raw.match(/^\s*/) ?? [""])[0].length;
    if (bodyOf !== -1 && ind > bodyOf) return raw;
    if (/^\s*#/.test(raw)) return "";
    bodyOf = /:\s*[|>][-+0-9]*\s*(?:#.*)?$/.test(raw) ? (raw.match(/^\s*(?:-\s+)?/) ?? [""])[0].length : -1;
    return raw;
  }).join("\n");
}

/** Keys whose meaning this guard reads. YAML lets a key be quoted (`"if": false`) or spaced from its
 *  colon (`if : false`), and GitHub honours both, but every reader above looks for the bare form, so
 *  the other spellings were invisible and the step they switch off was still credited. The supported
 *  syntax is declared instead: these keys are written bare, and any other spelling is refused.
 *  Script bodies are skipped, because text inside a block scalar is not a key. */
const READ_KEYS = "if|shell|run|steps|jobs|needs|defaults|continue-on-error|on|push|pull_request|branches|branches-ignore|types";
const ODD_KEY = new RegExp(`^\\s*(?:-\\s+)?(?:"(?:${READ_KEYS})"\\s*:|'(?:${READ_KEYS})'\\s*:|(?:${READ_KEYS})\\s+:)(?:\\s|$)`);
const TOLERATES_FAILURE = /^\s*(?:-\s+)?continue-on-error:\s*(.*)$/;
function keyLines(text) {
  const out = [];
  let bodyOf = -1;                                      // key column of the block scalar being skipped
  text.split("\n").forEach((raw, i) => {
    if (raw.trim() === "" || /^\s*#/.test(raw)) return;
    const ind = (raw.match(/^\s*/) ?? [""])[0].length;
    if (bodyOf !== -1 && ind > bodyOf) return;
    bodyOf = -1;
    out.push({ line: i + 1, raw });
    if (/:\s*[|>][-+0-9]*\s*(?:#.*)?$/.test(raw)) bodyOf = (raw.match(/^\s*(?:-\s+)?/) ?? [""])[0].length;
  });
  return out;
}

/* The events after `opened` that keep a pull-request check live. GitHub's default for
 * pull_request is [opened, synchronize, reopened]; naming `types` AT ALL replaces that default,
 * so a types list that omits synchronize stops re-checking later pushes. */
const LIFECYCLE_REQUIRED = "synchronize";

for (const [file, spec] of Object.entries(CONTRACT)) {
  const p = path.join(dir, file);
  if (!existsSync(p)) { errors.push(`${file}: missing from .github/workflows`); continue; }
  const text = withoutComments(readFileSync(p, "utf8"));
  checked.push(file);
  const filters = branchFilters(text);

  if (spec.gatesMain) {
    for (const trigger of ["push", "pull_request"]) {
      const f = filters.find((x) => x.trigger === trigger && x.branches);
      if (!f) { errors.push(`${file}: on.${trigger} has no \`branches:\` list, so its destination is unstated`); continue; }
      // GitHub evaluates branch patterns in order and the LAST pattern that matches decides, so
      // `[main, "!main"]` does not run on main at all. `includes("main")` cannot see that.
      let included = null, decidedBy = null;
      for (const pat of f.branches) {
        const neg = pat.startsWith("!");
        const body = neg ? pat.slice(1) : pat;
        if (matchesBranch(body, "main")) { included = !neg; decidedBy = pat; }
      }
      if (included !== true) {
        errors.push(
          included === false
            ? `${file}: on.${trigger}.branches is [${f.branches.join(", ")}] — the last pattern matching \`main\` is \`${decidedBy}\`, which EXCLUDES it, so this workflow no longer gates main`
            : `${file}: on.${trigger}.branches is [${f.branches.join(", ")}] and no pattern matches \`main\` — this workflow no longer gates main`,
        );
      }
    }
    const types = filters.find((x) => x.trigger === "pull_request" && x.types);
    if (types && !types.types.includes(LIFECYCLE_REQUIRED)) {
      errors.push(`${file}: on.pull_request.types is [${types.types.join(", ")}] and omits \`${LIFECYCLE_REQUIRED}\` — naming types replaces the default, so pushes after the pull request is opened are never re-checked`);
    }
  }

  const runs = runLines(text);
  const haystack = runs.map((r) => r.text);
  for (const cmd of spec.requires) {
    // The command must be the WHOLE line. `pnpm lint --help` prints usage and exits 0; it is not
    // a lint. Every required command in the real ci.yml is invoked bare, so this costs no valid
    // form, and a contract that wants arguments declares them in the string.
    // Attribution first: a required command only counts where branch protection can see it.
    const all = runs.filter((r) => stripTrailingComment(r.text) === cmd);
    const hit = all.find((r) => r.job === spec.primaryJob) ?? null;
    if (!hit && all.length) {
      const where = [...new Set(all.map((r) => r.job ?? "(no job)"))].join(", ");
      errors.push(
        `${file}: \`${cmd}\` runs in job ${where}, not in the protected primary job \`${spec.primaryJob}\` — ` +
          `a required check names one job, and work outside it is not gated by that check`,
      );
      continue;
    }
    if (!hit) {
      const near = runs.find((r) => stripTrailingComment(r.text).startsWith(cmd));
      // Name the real reason where there is one: a line that starts with the command but throws
      // its exit status away is a different failure from a line that never mentions it.
      if (near && DISCARDS_EXIT.some((re) => re.test(near.text))) {
        errors.push(`${file}:${near.line}: \`${cmd}\` cannot fail — its exit status is discarded (\`${near.text}\`)`);
        continue;
      }
      const shadow = near ? near.text : haystack.find((t) => t.includes(cmd.split(" ")[1] ?? cmd));
      errors.push(
        `${file}: required command \`${cmd}\` is not run` +
          (shadow ? ` — the nearest line is \`${shadow}\`, which is not that command` : ""),
      );
      continue;
    }
    if (hit.stepIf !== null && hit.stepIf !== undefined && !ALWAYS_TRUE_IF.has(hit.stepIf)) {
      errors.push(
        `${file}:${hit.stepLine}: \`${cmd}\` runs under \`if: ${hit.stepIf}\`, so it is not guaranteed to run — a required command's step must be unconditional`,
      );
    }
    // A job that can be switched off is a job whose steps prove nothing, however well formed.
    if (hit.jobIf !== null && hit.jobIf !== undefined && !ALWAYS_TRUE_IF.has(hit.jobIf)) {
      errors.push(
        `${file}:${hit.jobLine}: job \`${hit.job}\` runs under \`if: ${hit.jobIf}\`, so \`${cmd}\` is not guaranteed to run — the job holding a required command must be unconditional`,
      );
    }
    // Presence of the whole command is not enough if the shell has been told not to care.
    if (hit.errexit === false) {
      // Name the actual cause. Two different things switch errexit off, and reporting one when
      // the other is present sends the reader looking for a line that is not there.
      const cause = templateKeepsErrexit(hit.shell)
        ? "`set +e` is in effect at this line, which cancels the default `bash -e` shell"
        // Name WHERE the shell came from. A step that inherits a job or workflow default does not
        // "set" one, and a reader sent to look for a `shell:` key in the step finds nothing there.
        : `the step runs under \`shell: ${hit.shell}\` (${hit.shellFrom}), a custom template that replaces the default \`bash -e {0}\` and carries no errexit flag`;
      errors.push(
        `${file}:${hit.line}: \`${cmd}\` cannot fail the step — ${cause}, so a non-zero exit is ignored and the step's status comes from the last command`,
      );
    }
  }
  // A required build that is skipped is not a build that passed: branch protection waits for a
  // check that never reports. The steps can be perfect and still never execute.
  const graph = jobGraph(text);
  const blocked = skippedThroughNeeds(graph, spec.primaryJob);
  if (blocked) {
    errors.push(
      `${file}:${blocked.line}: the protected primary job \`${blocked.job}\` declares \`needs: ${blocked.prereq}\`, ` +
        `and \`${blocked.prereq}\` (line ${blocked.prereqLine}) ` +
        (blocked.prereqIf !== null && blocked.prereqIf !== undefined
          ? `runs under \`if: ${blocked.prereqIf}\`, so it is skipped`
          : `is itself skipped through \`${blocked.via}\``) +
        ` — a dependent job inherits that skip unless its own condition overrides it, so the required build never runs`,
    );
  }
  for (const { line, raw } of keyLines(text)) {
    if (ODD_KEY.test(raw)) {
      errors.push(`${file}:${line}: \`${raw.trim()}\` spells a key this guard reads in a form it does not support — write the key bare, with no quotes and no space before the colon`);
    }
    // Only a literal `false` is known to keep the failure. `${{ true }}`, a quoted "true" and any
    // expression may all tolerate it.
    const value = TOLERATES_FAILURE.exec(raw)?.[1];
    if (value !== undefined && stripTrailingComment(value) !== "false") {
      errors.push(`${file}:${line}: \`${raw.trim()}\` may tolerate a failure, so it does not fail the workflow — only \`continue-on-error: false\` is accepted`);
    }
  }
}

if (!checked.length) {
  console.error("check-ci-command-integrity: checked no workflow at all — this is a failure, not a pass");
  process.exit(2);
}
if (errors.length) {
  console.error(errors.map((e) => `  ✗ ${e}`).join("\n"));
  console.error(`\ncheck:ci-command-integrity failed (${errors.length}).`);
  process.exit(1);
}
console.log(`check:ci-command-integrity ok — ${checked.length} workflow${checked.length === 1 ? "" : "s"}: destination, lifecycle and substantive commands all hold.`);
