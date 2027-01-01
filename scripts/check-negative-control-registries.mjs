#!/usr/bin/env node
/**
 * check-negative-control-registries.mjs — the gate over the negative controls themselves.
 *
 *   node scripts/check-negative-control-registries.mjs                   run every check
 *   node scripts/check-negative-control-registries.mjs --negative=<id>   require one check to fail
 *   node scripts/check-negative-control-registries.mjs --list-negatives
 *
 * The defect it exists for. A negative control is the only thing that distinguishes a gate that
 * passes from a gate that cannot fail, so the controls are the load-bearing half of this
 * repository's CI. Nothing checked them. Three ways they rot, all three measured on
 * `6b1c990e` before this gate was written:
 *
 *   1. THE LIST GOES EMPTY AND THE STEP STAYS GREEN. `for control in $(node x --list-negatives)`
 *      discards the command substitution's exit status, so a script that errors and writes only to
 *      stderr yields an empty word list, the loop body never runs, and the step exits 0 having
 *      asserted nothing. Reproduced at the real call site: with `js-yaml` absent,
 *      `check-native-publish-preflight.mjs --list-negatives` crashes with 17 lines of stderr and
 *      prints nothing, and the verbatim step body from `ci.yml` exits 0 with zero controls run.
 *      Filed as #516; repaired in #542, which this gate turns from a repair into an invariant.
 *
 *   2. A REGISTRY IS DRIVEN BY NOTHING. `scripts/adoption/pm-matrix.mjs` declares seven negative
 *      controls and is named by no workflow, no `package.json` alias, no turbo task and no other
 *      script. `scripts/seo-negative-controls.mjs` was in the same state until #625. A control that
 *      runs nowhere is indistinguishable from a control that does not exist.
 *
 *   3. A HAND-COPIED MATRIX DRIFTS FROM ITS SCRIPT. Four workflows drive their controls through a
 *      literal `strategy.matrix.control` list, which is a second copy of the script's registry with
 *      nothing holding the two together. All four were measured in sync on `6b1c990e`, so this is
 *      latent rather than live — but a control added to a script and not to the matrix would never
 *      run, and the counting guard from (1) cannot see it, because `-lt 1` catches a registry that
 *      was emptied and not a control that was deleted. #516 names that gap and leaves it open.
 *
 * What this gate does NOT do: it does not run any other gate's controls, and it does not judge
 * whether a control is a good one. It checks that every declared control is reachable from CI and
 * that nothing can quietly stop executing. One rule, one gate.
 *
 * Every mutation this gate performs on itself is performed on an in-memory copy of the parsed
 * workflow or the listed registry. Nothing is written to the working tree, so there is no restore
 * step to get wrong and no way for an interrupted run to leave the checkout modified.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";

import { probeLoop } from "./lib/control-loop-behaviour.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const WORKFLOWS = ".github/workflows";
const SCRIPTS = "scripts";

/**
 * Loop sites in `ci.yml` that are still the bare `for control in $(…)` shape, each with the pull
 * request that repairs it. An entry is permission for one named site to keep the shape that #516
 * describes, for as long as its repair is unmerged — not permission for the shape in general: a new
 * bare loop anywhere else fails `loop-shape-guarded` immediately.
 *
 * These expire. `exceptions-are-live` fails once a site is guarded, and names the entry to delete,
 * so merging #542 requires deleting both of these lines. That is deliberate: an exception register
 * nobody is forced to prune becomes a list of defects nobody reads.
 *
 * An entry names a workflow, a job, a step and a script, all four. Keying on the workflow and the
 * script alone was a fail-open that Codex's exact-head review of `a807ea89` reproduced: a second
 * bare loop over the same script in a different job of `ci.yml` inherited this entry silently, and
 * the expiry check searched by the same broad identity, so one entry could grandfather any number
 * of sites. One entry, one site.
 */
const UNGUARDED_LOOP_EXCEPTIONS = [
  // Emptied deliberately. The two entries that stood here grandfathered the native publish
  // preflight and the SwiftUI mirror route "until #542 merges". Measured on `bba5fbb6`, those two
  // sites were two of the five that fail open, and the entries were what made this very check exit
  // 0 over a tree with twenty-one measured fail-open arms: the register was protecting the defect
  // it was written to track. Nothing is weakened by removing them, because the behaviour contract
  // below now applies to those two sites exactly as it does to every other.
  //
  // An entry may be added again, but only as one entry for one named site with an owner, and
  // `exceptions-are-live` will delete it the moment that site behaves.
];

/**
 * Registries that exist and that no workflow drives. One entry today, and it is not a shape defect
 * that can be repaired in a YAML diff: `pm-matrix.mjs` installs `@kinetixui/ui` and
 * `@kinetixui/tokens` into a clean fixture under npm, pnpm, Yarn and Bun, and resolves the CLI
 * through four execute routes, so driving it in CI means network access and a Bun on the runner.
 * Measured 2026-11-22 rather than assumed: the whole four-manager matrix takes 45s, its seven
 * controls under a second each, and the Yarn Classic install cell FAILS — the documented known
 * failure — so a naive wiring would be red forever. The wiring that carries that cell already
 * exists as #482, whose step runs `pm-matrix.mjs --check` against an expectations file, and
 * neither the flag nor the file is on `main`. An owner's call about CI cost and scope, not a
 * defect to fix quietly, so it is recorded here instead.
 *
 * The entry is the opposite of hiding it: `orphans-are-live` fails the moment the script IS driven,
 * naming this line, so the register cannot outlive the question it holds open.
 */
const ORPHANED_REGISTRY_EXCEPTIONS = [
  {
    script: "scripts/adoption/pm-matrix.mjs",
    why: "seven controls over the four package managers the documentation offers. Measured 2026-11-22: all seven pass in under a second each, the whole matrix runs in 45s, and the Yarn Classic install cell FAILS by design, so wiring it needs #482's `--check` and its expectations file, neither of which is on main. Needs runner network and a Bun; Yarn Berry is one npm install, not a network-policy change",
  },
];

const NEGATIVES = {
  "unguarded-loop-appears": {
    breaks: "loop-shape-guarded",
    why: "a bare `for control in $(… --list-negatives)` loop is the #516 shape, and a new one must fail even though two grandfathered sites are listed",
  },
  "loop-exposes-a-wildcard": {
    breaks: "loop-shape-guarded",
    why: "a loop in the exact spelling #542 used still expands an id containing `*`, so it invokes identifiers nobody listed; the old predicate blessed that spelling by name",
  },
  "loop-credits-a-silent-control": {
    breaks: "loop-shape-guarded",
    why: "a loop whose announcement tally is deleted credits a control that exits 0 printing nothing, which exit status alone cannot detect",
  },
  "valid-alternative-spelling-is-accepted": {
    accepts: true,
    why: "a `mapfile` loop that trims each line, counts the names it will iterate, refuses an empty list and tallies the announcements satisfies every arm, so it must PASS — a predicate that rejects it is testing a spelling, which is the defect this remediation exists to remove",
  },
  "warning-only-guard": {
    breaks: "loop-shape-guarded",
    why: "a block that captures the list, only warns when the count is short, and carries an unrelated `exit 1` elsewhere still exits 0 on an empty list, so it must not read as guarded",
  },
  "exception-leaks-to-another-job": {
    breaks: "loop-shape-guarded",
    why: "a second bare loop over an excepted script, in another job, must fail on its own rather than inherit the one entry that names a different site",
  },
  "mentioned-not-invoked": {
    breaks: "registry-has-a-driver",
    why: "an echoed command line is a mention, not an execution, so a step that only prints the invocation must not count as driving the registry",
  },
  "heredoc-payload-counts-as-a-driver": {
    breaks: "registry-has-a-driver",
    why: "a heredoc that prints the invocation executes nothing, so the payload of a `cat <<EOF` must not count as driving the registry either",
  },
  "loop-lists-but-never-invokes": {
    breaks: "driver-invokes-its-controls",
    why: "a loop that captures the list, guards the count and logs each id but never runs `--negative=` executes no controls at all, and the registry must not read as driven",
  },
  "loop-repeats-one-control": {
    breaks: "driver-invokes-its-controls",
    why: "a loop that iterates the whole list but invokes one fixed id each time runs the right NUMBER of controls and covers one name, so the identifiers must be compared and not only counted",
  },
  "matrix-argument-ignores-the-matrix": {
    breaks: "driver-invokes-its-controls",
    why: "a matrix step whose `--negative=` argument is a literal id runs that one control in every cell, so the matrix covers one name and claims to cover all of them",
  },
  "invocation-sits-after-done": {
    breaks: "driver-invokes-its-controls",
    why: "an invocation one line past `done` consumes the loop variable but runs once, on the last name only, so it must not count as driving the loop",
  },
  "env-binding-collapses-the-matrix": {
    breaks: "driver-invokes-its-controls",
    why: "`${{ matrix.control && 'x' }}` mentions the matrix and delivers one fixed control to every cell, so presence of the words cannot stand in for identity",
  },
  "count-is-not-zero-on-empty": {
    breaks: "loop-shape-guarded",
    why: "`wc -c` returns 1 for an empty list, so a guard built on it never fires; a count only guards the loop if the operation is zero on empty",
  },
  "shell-reassigns-the-matrix-variable": {
    breaks: "driver-invokes-its-controls",
    why: "a `CONTROL=…` line in the step's own shell overrides the YAML binding, so every cell runs one control while the env block still reads correctly",
  },
  "shell-exports-the-matrix-variable": {
    breaks: "driver-invokes-its-controls",
    why: "an `export CONTROL=…` line in the step's own shell overrides the YAML binding, so every cell runs one control while the env block still reads correctly",
  },
  "registry-driven-nowhere": {
    breaks: "registry-has-a-driver",
    why: "a registry no workflow names is a set of controls that never execute, which is how pm-matrix's seven went unnoticed",
  },
  "exclude-on-another-axis-removes-cells": {
    breaks: "matrix-matches-registry",
    why: "GitHub matches an exclusion partially, so `exclude: [{ os: … }]` removes every control's cell without naming one; the reducer must enumerate rather than look for `control` in the entry",
  },
  "matrix-excludes-a-control": {
    breaks: "matrix-matches-registry",
    why: "a control removed by `exclude` never runs, so the declared list over-reports coverage and the registry comparison must see the effective set",
  },
  "matrix-drops-a-control": {
    breaks: "matrix-matches-registry",
    why: "a control present in the script and missing from the matrix never runs, and the counting guard cannot see it",
  },
  "matrix-invents-a-control": {
    breaks: "matrix-matches-registry",
    why: "a matrix entry the script does not know is a step that fails for the wrong reason, or a stale name left behind by a rename",
  },
  "empty-registry": {
    breaks: "registry-non-empty",
    why: "a script that lists no controls is the emptied registry #516 describes, and it must fail here rather than pass quietly in a loop",
  },
  "stale-orphan-exception": {
    breaks: "orphans-are-live",
    why: "an orphan exception for a registry that is now driven would keep an answered question open in the register forever",
  },
  "stale-exception": {
    breaks: "exceptions-are-live",
    why: "an exception for a site that is already guarded would outlive its repair and keep the shape permitted forever",
  },
};

if (process.argv.includes("--list-negatives")) {
  for (const id of Object.keys(NEGATIVES)) console.log(id);
  process.exit(0);
}

const negativeId = process.argv.find((a) => a.startsWith("--negative="))?.slice("--negative=".length);
if (negativeId && !NEGATIVES[negativeId]) {
  console.error(`Unknown negative control ${negativeId}. --list-negatives shows them.`);
  process.exit(2);
}

const failures = [];
const fail = (rule, message) => failures.push({ rule, message });

// ── Discovery ────────────────────────────────────────────────────────────────

/** Every `.mjs` under scripts/ whose own source offers the `--list-negatives` flag. */
function discoverRegistries() {
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(join(ROOT, dir)).sort()) {
      const rel = `${dir}/${entry}`;
      if (statSync(join(ROOT, rel)).isDirectory()) {
        walk(rel);
        continue;
      }
      if (!entry.endsWith(".mjs")) continue;
      const source = readFileSync(join(ROOT, rel), "utf8");
      // Two signals, either of which is enough. A direct argv test is the common shape; a usage
      // header advertising the flag is the house convention and is the ONLY signal that finds
      // scripts/adoption/pm-matrix.mjs, which reads the flag through a `has('list-negatives')`
      // helper and so matches no pattern containing the literal `--list-negatives` beside `argv`.
      // That script is also the one registry in the tree that no workflow drives, so a discovery
      // rule built on the argv shape alone would have hidden the defect this gate exists to find.
      const readsArgv = /argv[\s\S]{0,120}--list-negatives/.test(source);
      const documentsFlag = /^\s*\*?\s*node\s+scripts\/\S+\.mjs\s+--list-negatives\s*$/m.test(source);
      if (readsArgv || documentsFlag) found.push(rel);
    }
  };
  walk(SCRIPTS);
  return found;
}

/** A quoted argument stripped to its payload: `"$CONTROL"` -> `$CONTROL`. */
const unquote = (arg) => arg.replace(/^["']|["']$/g, "");

/**
 * The complete argument beginning at `from`. Reading to the next space is wrong: Codex's review of
 * `c0afcffd` found that `--negative="${{ matrix.control }}"` — the inline form this gate's own
 * message advertises — captured only `"${{`, so a correctly wired workflow FAILED the gate. A false
 * failure is its own defect, so the argument is now read to its closing quote, to the closing `}}`
 * of a GitHub expression, or to whitespace, in that order.
 */
function argumentAt(line, from) {
  const rest = line.slice(from);
  if (rest.startsWith('"') || rest.startsWith("'")) {
    const q = rest[0];
    const end = rest.indexOf(q, 1);
    return end === -1 ? rest : rest.slice(0, end + 1);
  }
  if (rest.startsWith("${{")) {
    const end = rest.indexOf("}}");
    return end === -1 ? rest : rest.slice(0, end + 2);
  }
  return rest.match(/^\S*/)[0];
}

/** True when the argument is the loop's own variable, so each iteration runs a different control. */
function consumesVariable(arg, name) {
  return new RegExp(`^\\$(?:\\{${name}\\}|${name})$`).test(unquote(arg));
}

/**
 * The lines between a loop's `do` and its matching `done`, or null when the pair cannot be found.
 * Codex's review of `c0afcffd` moved the invocation one line PAST `done`: it still consumed the
 * variable, so the step read as a driver, while the loop body ran nothing and the single surviving
 * call executed only the last control the loop had left in the variable. Collecting arguments from
 * the whole step lost the one relationship that mattered — the call has to be in the body.
 */
function loopBody(run, variable) {
  const lines = run.split("\n").map((l) => l.replace(/#.*$/, ""));
  const start = lines.findIndex((l) => new RegExp(`for\\s+${variable}\\s+in\\s`).test(l));
  if (start === -1) return null;
  let depth = 0;
  const body = [];
  for (let i = start; i < lines.length; i += 1) {
    const line = lines[i];
    const opens = (line.match(/(?:^|[;\s])do(?:$|[;\s])/g) ?? []).length;
    const closes = (line.match(/(?:^|[;\s])done(?:$|[;\s])/g) ?? []).length;
    if (i > start || opens > 0) {
      if (i > start) body.push(line);
      depth += opens - closes;
      if (depth <= 0 && (i > start || closes > 0)) return opens === 0 && closes === 0 && i === start ? null : body;
    }
  }
  return null; // no matching `done`: an unrecognised shape, not a body
}

/**
 * The word a step's `for` loop binds, so its body can be checked for consuming it. Preference order
 * matters: the bare `#516` shape names the variable in the same statement as the list, the guarded
 * shape names it against the captured variable, and only then is the first `for` in the step used.
 */
function loopVariable(run, script) {
  const self = script.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const bare = run.match(new RegExp(`for\\s+(\\w+)\\s+in\\s+\\$\\([^)]*${self}\\s+--list-negatives`));
  if (bare) return bare[1];
  const captured = run.match(new RegExp(`^\\s*(\\w+)=\\$\\([^)]*${self}\\s+--list-negatives`, "m"));
  if (captured) {
    const iterates = run.match(new RegExp(`for\\s+(\\w+)\\s+in\\s+\\$(?:\\{${captured[1]}\\}|${captured[1]}\\b)`));
    if (iterates) return iterates[1];
  }
  return run.match(/for\s+(\w+)\s+in\s/)?.[1] ?? null;
}

/**
 * The controls a literal matrix will ACTUALLY run. This enumerates the matrix instead of reasoning
 * about it, because two rounds of reasoning about it were both wrong:
 *
 *   - `d0c559b2` copied `matrix.control` verbatim, so `exclude: [{ control: missing-import }]` left
 *     that control certified while GitHub never ran the cell.
 *   - `160bfe70` subtracted only exclusions that named `control` ALONE. GitHub matches an exclusion
 *     PARTIALLY, so `exclude: [{ os: macos-latest }]` removes every control's cell without naming
 *     one — six controls stayed certified and none ran. The same round filtered `include` against
 *     the declared list, so re-adding an excluded combination through `include`, which GitHub
 *     explicitly supports, made a correct workflow FAIL.
 *
 * So: build the product of the real axes, drop every combination an `exclude` entry matches on the
 * keys it names, then union in the controls that `include` entries name. An include entry either
 * updates a matching combination or adds a new one, so in both cases a cell with that control
 * exists. An exclusion naming a key that is not an axis here cannot be evaluated, and a matrix large
 * enough to be worth enumerating lazily is refused rather than approximated.
 *
 * https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstrategymatrixexclude
 */
const MAX_COMBINATIONS = 10000;

function effectiveControls(matrix) {
  if (!Array.isArray(matrix?.control)) return { controls: [] };
  const axes = Object.entries(matrix).filter(([k, v]) => k !== "include" && k !== "exclude" && Array.isArray(v));
  const axisKeys = new Set(axes.map(([k]) => k));

  for (const entry of matrix.exclude ?? []) {
    const unknown = Object.keys(entry ?? {}).filter((k) => !axisKeys.has(k));
    if (unknown.length > 0) {
      return { why: `an \`exclude\` entry constrains ${unknown.join(", ")}, which is not a matrix axis in this job, so its effect cannot be established` };
    }
  }

  const size = axes.reduce((n, [, v]) => n * v.length, 1);
  if (size > MAX_COMBINATIONS) {
    return { why: `the matrix expands to ${size} combinations, past the ${MAX_COMBINATIONS} this check will enumerate` };
  }

  let combinations = [{}];
  for (const [key, values] of axes) {
    combinations = combinations.flatMap((c) => values.map((v) => ({ ...c, [key]: v })));
  }
  // GitHub removes a combination when it matches an exclusion on every key that exclusion names.
  const excluded = (c) => (matrix.exclude ?? []).some((e) => Object.entries(e ?? {}).every(([k, v]) => c[k] === v));
  const controls = new Set(combinations.filter((c) => !excluded(c)).map((c) => c.control).filter(Boolean));
  // `include` is applied after exclusions and can put an excluded combination back.
  for (const entry of matrix.include ?? []) if (entry?.control) controls.add(entry.control);
  return { controls: [...controls] };
}

/** `${{ matrix.control }}` and nothing else — no operators, no fallback, no second expression. */
const IS_MATRIX_CONTROL = /^\$\{\{\s*matrix\.control\s*\}\}$/;

/**
 * Why `matrix.control` is checked for IDENTITY and not for presence: Codex's review of `c0afcffd`
 * showed that `CONTROL: ${{ matrix.control && 'missing-import' }}` contains `matrix.control`, passes
 * a substring test, and makes every cell run `missing-import`. A substring says the expression
 * MENTIONS the matrix; only identity says the cell RECEIVES it.
 *
 * So this is an allowlist. Two shapes are recognised — the expression written inline as the whole
 * argument, and an env binding whose whole value is that expression — and every other shape is
 * refused with its reason rather than guessed at. Refusing an unrecognised shape can only cost a
 * workflow author one explicit line; accepting one costs the controls silently.
 */
function tracesToMatrixControl(arg, bindings, run = "") {
  const payload = unquote(arg);
  if (IS_MATRIX_CONTROL.test(payload)) return { ok: true };
  const name = payload.match(/^\$\{?(\w+)\}?$/)?.[1];
  if (!name) {
    return { ok: false, why: `the argument ${arg} is neither \`\${{ matrix.control }}\` nor a single variable reference` };
  }
  if (!(name in bindings)) {
    return { ok: false, why: `$${name} is not bound by the step, the job or the workflow, so what it holds cannot be established here` };
  }
  const value = String(bindings[name]);
  if (!IS_MATRIX_CONTROL.test(value.trim())) {
    return { ok: false, why: `$${name} is bound to \`${value}\`, which is not \`\${{ matrix.control }}\` itself` };
  }
  // Codex's review of `83b67510`: a `CONTROL=missing-import` line in the step's own shell overrides
  // the YAML binding, and a binding read from YAML alone cannot see that. The environment is only
  // what the cell receives if the shell does not reassign it.
  // Its review of `422cbdb8` then showed `export CONTROL=missing-import` doing the same. `read`,
  // `printf -v`, `unset` and a defaulting expansion can too, so this does not list ways to assign:
  // the step may only EXPAND the variable, as `$CONTROL` or `${CONTROL}`. Any other mention is refused.
  const code = run.replace(/^\s*#.*$/gm, "");
  const plainExpansion = new RegExp(`\\$${name}\\b|\\$\\{${name}\\}`, "g");
  if (new RegExp(`\\b${name}\\b`).test(code.replace(plainExpansion, ""))) {
    return { ok: false, why: `the step's own shell names $${name} other than to expand it, which can override the \`${value}\` binding` };
  }
  return { ok: true };
}

/** `--list-negatives`, run for real. Exit status and stdout are both part of the contract. */
function listControls(script) {
  try {
    const out = execFileSync(process.execPath, [script, "--list-negatives"], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    // Several registries print `id<TAB>why`; the id is the first field.
    return out.split("\n").map((l) => l.trim().split(/\s|\t/)[0]).filter(Boolean);
  } catch (error) {
    fail("registry-non-empty", `${script} --list-negatives exited ${error.status ?? "non-zero"}; a registry that cannot be listed cannot be driven`);
    return [];
  }
}

/**
 * Every place a workflow drives a registry. Two shapes exist and they fail differently, so both are
 * recognised rather than normalised: a shell loop over `--list-negatives`, and a literal
 * `strategy.matrix.control` list feeding `--negative="$CONTROL"`.
 */
function discoverDrivers() {
  const loops = [];
  const matrices = [];
  for (const file of readdirSync(join(ROOT, WORKFLOWS)).sort()) {
    if (!/\.ya?ml$/.test(file)) continue;
    const doc = yaml.load(readFileSync(join(ROOT, WORKFLOWS, file), "utf8"));
    for (const [jobId, job] of Object.entries(doc?.jobs ?? {})) {
      const matrix = job?.strategy?.matrix;
      const controls = matrix?.control;
      const effective = effectiveControls(matrix);
      for (const step of job?.steps ?? []) {
        const run = typeof step?.run === "string" ? step.run : "";
        if (!run) continue;
        const site = { workflow: file, job: jobId, step: step?.name ?? "(unnamed step)" };
        // Nearest binding wins, as it does on the runner.
        const bindings = { ...(doc?.env ?? {}), ...(job?.env ?? {}), ...(step?.env ?? {}) };
        // The pattern ends AT `--negative=` so `invocations()` reads the whole argument with
        // `argumentAt()`. A `(\S*)` group here would stop at the first space and hand the rule
        // `"${{` instead of `"${{ matrix.control }}"`, which is how a correct workflow came to fail.
        const calls = invocations(run, /(\S+\.mjs)\s+--negative=/g);
        for (const found of invocations(run, /(\S+\.mjs)\s+--list-negatives/g)) {
          loops.push({ ...site, script: found.script, run });
        }
        for (const found of calls) {
          // Only a literal list is a second copy of the registry. A `fromJSON` matrix computed from a
          // job output is a different failure mode (an empty matrix skips the job) and is not claimed here.
          if (Array.isArray(controls)) {
            matrices.push({
              ...site,
              script: found.script,
              // The effective set, so a control the matrix excludes is not certified as covered.
              controls: effective.controls ?? [],
              unrecognisedMatrix: effective.why,
              arg: found.arg,
              bindings,
              run,
            });
          }
        }
      }
    }
  }
  return { loops, matrices };
}

/**
 * The matches in a `run:` block that are COMMANDS rather than mentions.
 *
 * Codex's exact-head review of `a807ea89` reproduced why this distinction is load-bearing: with the
 * naive `matchAll` over the whole block, replacing `native-swiftui.yml`'s invocation with
 * `echo node scripts/adoption/swiftui-consumer.mjs --negative="$CONTROL"` kept both driver discovery
 * and matrix equality intact while executing nothing at all, and a comment merely naming an orphaned
 * registry was enough to expire its exception. Textual occurrence is not execution.
 *
 * So a match counts only when it stands at the start of a command on its own line: preceded by
 * nothing but whitespace, a shell separator, or an interpreter prefix, outside quotes, and not
 * behind `echo`/`printf`/`:`. Comments are stripped first.
 *
 * Codex's review of the first repair, `ab8251b6`, found that line-by-line scanning was not enough:
 * a `cat <<'EOF'` whose payload is the invocation read as a command, because quote and
 * command-position state restarted on every line. Replacing `native-swiftui.yml`'s real call with
 * that block kept driver discovery and matrix equality intact while executing nothing. The scanner
 * now carries two pieces of state across lines -- the open heredoc delimiter and a string left
 * open -- and treats everything inside either as data. Stripping at `#` is cruder than a shell
 * parser and can discard a legitimate `#` inside a quoted argument — which can only make this
 * stricter, turning a real driver into a reported "driven by nothing" rather than a silent pass.
 */
/**
 * The quote a line leaves open, or null. Scanning character by character is what distinguishes a
 * line that merely contains quotes from one that ENDS inside a string; counting quote marks cannot,
 * because a line can hold an odd number of each and still end closed.
 */
function danglingQuote(line) {
  let open = null;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (open === null && (c === '"' || c === "'")) open = c;
    else if (open === c) open = null;
    else if (open === '"' && c === "\\") i += 1; // escapes act only inside double quotes
  }
  return open;
}

/** The delimiter a line's heredoc redirection opens, or null. `<<-` and quoted forms included. */
function heredocDelimiter(line) {
  const m = line.match(/<<-?\s*(?:"([^"]+)"|'([^']+)'|([A-Za-z_][A-Za-z0-9_]*))/);
  return m ? (m[1] ?? m[2] ?? m[3]) : null;
}

function invocations(run, pattern) {
  const found = [];
  let heredoc = null; // inside a heredoc payload: every line is data
  let quoted = null;  // inside a string opened on an earlier line: likewise
  for (const raw of run.split("\n")) {
    if (heredoc !== null) {
      if (raw.trim() === heredoc) heredoc = null;
      continue;
    }
    if (quoted !== null) {
      if (raw.includes(quoted)) quoted = null;
      continue;
    }
    const line = raw.replace(/#.*$/, "");
    for (const m of line.matchAll(pattern)) {
      const before = line.slice(0, m.index);
      const atCommandStart = /(?:^|[;&|(]|\b(?:then|do|else)\b)\s*(?:(?:node|pnpm\s+(?:exec|dlx)|npx)\s+)?$/.test(before);
      const insideQuotes = danglingQuote(before) !== null;
      const echoed = /\b(?:echo|printf)\b|(?:^|\s):\s/.test(before);
      if (atCommandStart && !insideQuotes && !echoed) {
        const arg = m[0].endsWith("=") ? argumentAt(line, m.index + m[0].length) : (m[2] ?? "");
        found.push({ script: m[1], arg, line });
      }
    }
    // State for the lines that follow. A real command can itself open a heredoc, so this runs after
    // the match above rather than instead of it.
    const delimiter = heredocDelimiter(raw);
    if (delimiter !== null) heredoc = delimiter;
    else quoted = danglingQuote(line);
  }
  return found;
}

// ── Rules ────────────────────────────────────────────────────────────────────

const escapeRe = (literal) => literal.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Is this loop safe? Not "is it written the way #542 wrote it" — that question was the defect.
 *
 * The predicate this replaces required a count by `grep -c .` over `printf`/`echo` and a literal
 * `for … in $list`. Measured over 200 arms it accepted `main` at twenty-one fail-open arms and
 * rejected the fully repaired tree at zero, and returned the same finding for a correct loop as
 * for a deliberately restored #516 one. A spelling cannot tell those apart: the property is what
 * the loop DOES when a lister or a control misbehaves.
 *
 * So the step's own `run:` block is executed, in a disposable directory, against a stub lister and
 * a stub control whose behaviour the probe chooses, under `bash -e` with no `pipefail` — GitHub's
 * shell for a `run:` that declares none, which this workflow does not. Thirteen arms cover the
 * clauses: reject an empty, whitespace-only or truncated listing; reject a control that exits 0
 * having announced nothing; invoke no identifier nobody listed; propagate a control failure, a
 * mid-loop failure, a crashed subprocess and a killed one; and accept a normal listing while
 * running exactly as many controls as were listed.
 *
 * Any implementation satisfying those arms passes, in whatever shell its author prefers. Any that
 * fails one is reported by the clause and the arm that caught it, never by a shell construct, so
 * the message tells the reader what to fix rather than what to copy.
 */
function loopShape(run, script) {
  const probed = probeLoop({ run, script });
  // Two rules read the same probe, each from the arms that belong to it. `loop-shape-guarded` owns
  // the arms about refusal — an empty, whitespace-only or truncated listing, a control that exits 0
  // having announced nothing, an expanded identifier, a failure that must propagate.
  // `driver-invokes-its-controls` owns the arms about execution: a normal listing must produce one
  // invocation per listed control. Keeping them apart matters, because a loop that runs nothing and
  // a loop that fails open are different defects with different repairs.
  if (!probed.failOpenWhy) return { shape: "guarded", why: "", executionWhy: probed.executionWhy, arms: probed.arms };
  return { shape: "fail-open", why: probed.failOpenWhy, executionWhy: probed.executionWhy, arms: probed.arms };
}

function run({ control } = {}) {
  const registries = discoverRegistries();
  const { loops, matrices } = discoverDrivers();
  const exceptions = control === "stale-exception"
    // A site that IS guarded, claimed as an exception. check-create-schema's loop is guarded on
    // `6b1c990e`, so this is the real stale shape and not an invented one.
    ? [...UNGUARDED_LOOP_EXCEPTIONS, { workflow: "ci.yml", job: "build", step: "Create document schema: negative controls", script: "scripts/check-create-schema.mjs", owner: "#542" }]
    : UNGUARDED_LOOP_EXCEPTIONS;

  if (registries.length === 0) fail("registry-non-empty", "no script under scripts/ offers --list-negatives, which cannot be right");

  const controlsByScript = new Map();
  for (const script of registries) {
    let listed = listControls(script);
    if (control === "empty-registry" && script === "scripts/check-taxonomy-namespaces.mjs") listed = [];
    controlsByScript.set(script, listed);
    if (listed.length === 0) {
      fail("registry-non-empty", `${script} lists no negative controls; an empty registry makes every loop over it pass having proved nothing`);
    }
  }

  if (control === "count-is-not-zero-on-empty") {
    loops.push({
      workflow: "a11y-browser.yml", job: "navigation-negative-controls", step: "A loop counting bytes instead of lines",
      script: "scripts/check-taxonomy-namespaces.mjs",
      run: 'controls=$(node scripts/check-taxonomy-namespaces.mjs --list-negatives)\n'
        + 'count=$(printf \'%s\\n\' "$controls" | wc -c)\n'
        + 'if [ "$count" -lt 1 ]; then echo "no negative controls were listed"; exit 1; fi\n'
        + 'for control in $controls; do\n'
        + '  node scripts/check-taxonomy-namespaces.mjs --negative="$control"\n'
        + 'done\n',
    });
  }
  if (control === "exclude-on-another-axis-removes-cells") {
    // Judged through the real reducer: an exclusion that names only `os` must still empty the
    // control axis. If the reducer goes back to looking for `control` in the entry, this passes.
    const script = "scripts/adoption/swiftui-consumer.mjs";
    const reduced = effectiveControls({
      control: [...(controlsByScript.get(script) ?? [])],
      os: ["macos-latest"],
      exclude: [{ os: "macos-latest" }],
    });
    matrices.push({
      workflow: "native-swiftui.yml", job: "consumer-negative-controls", step: "Negative control: an axis-wide exclusion",
      script,
      controls: reduced.controls ?? [],
      unrecognisedMatrix: reduced.why,
      arg: '"$CONTROL"',
      bindings: { CONTROL: "${{ matrix.control }}" },
      run: 'node ' + script + ' --negative="$CONTROL"\n',
    });
  }
  if (control === "matrix-excludes-a-control") {
    // Judged through the real reducer: the site carries the raw matrix, and `effectiveControls()`
    // is what must drop the excluded entry.
    const script = "scripts/adoption/swiftui-consumer.mjs";
    const declared = [...(controlsByScript.get(script) ?? [])];
    const reduced = effectiveControls({ control: declared, exclude: [{ control: declared[0] }] });
    matrices.push({
      workflow: "native-swiftui.yml", job: "consumer-negative-controls", step: "Negative control: an excluded cell",
      script,
      controls: reduced.controls ?? [],
      arg: '"$CONTROL"',
      bindings: { CONTROL: "${{ matrix.control }}" },
      run: 'node ' + script + ' --negative="$CONTROL"\n',
    });
  }
  if (control === "shell-reassigns-the-matrix-variable") {
    matrices.push({
      workflow: "native-swiftui.yml", job: "consumer-negative-controls", step: "Negative control: a reassigned variable",
      script: "scripts/check-taxonomy-namespaces.mjs",
      controls: [...(controlsByScript.get("scripts/check-taxonomy-namespaces.mjs") ?? [])],
      arg: '"$CONTROL"',
      bindings: { CONTROL: "${{ matrix.control }}" },
      run: 'CONTROL=missing-import\nnode scripts/check-taxonomy-namespaces.mjs --negative="$CONTROL"\n',
    });
  }
  if (control === "shell-exports-the-matrix-variable") {
    matrices.push({
      workflow: "native-swiftui.yml", job: "consumer-negative-controls", step: "Negative control: an exported variable",
      script: "scripts/check-taxonomy-namespaces.mjs",
      controls: [...(controlsByScript.get("scripts/check-taxonomy-namespaces.mjs") ?? [])],
      arg: '"$CONTROL"',
      bindings: { CONTROL: "${{ matrix.control }}" },
      run: 'export CONTROL=missing-import\nnode scripts/check-taxonomy-namespaces.mjs --negative="$CONTROL"\n',
    });
  }
  if (control === "loop-exposes-a-wildcard") {
    // #542's spelling, verbatim: `tr -s` settles whitespace and `grep -c .` counts lines, but the
    // `for` still splits on IFS and expands globs, so an id containing `*` becomes as many words as
    // the working directory has entries. Measured, not argued: the probe plants three files and
    // counts what the loop invoked.
    loops.push({
      workflow: "a11y-browser.yml", job: "navigation-negative-controls", step: "A loop in the blessed spelling",
      script: "scripts/check-taxonomy-namespaces.mjs",
      run: 'controls=$(node scripts/check-taxonomy-namespaces.mjs --list-negatives)\n'
        + 'controls=$(printf \'%s\' "$controls" | tr -s \'[:space:]\' \'\\n\')\n'
        + 'count=$(printf \'%s\\n\' "$controls" | grep -c . || true)\n'
        + 'if [ "$count" -lt 1 ]; then echo "no negative controls were listed"; exit 1; fi\n'
        + 'for control in $controls; do\n'
        + '  echo "--- $control"\n'
        + '  node scripts/check-taxonomy-namespaces.mjs --negative="$control"\n'
        + 'done\n',
    });
  }
  if (control === "loop-credits-a-silent-control") {
    // Everything the repaired block has except the tally. The count is the iteration count and an
    // empty list is refused, so every structural link holds; only the announcement check is gone,
    // and a control that exits 0 in silence passes.
    loops.push({
      workflow: "a11y-browser.yml", job: "navigation-negative-controls", step: "A loop with no announcement tally",
      script: "scripts/check-taxonomy-namespaces.mjs",
      run: 'controls=$(node scripts/check-taxonomy-namespaces.mjs --list-negatives)\n'
        + 'set -f\n'
        + 'set -- $controls\n'
        + 'count=$#\n'
        + 'if [ "$count" -lt 1 ]; then echo "no negative controls were listed"; exit 1; fi\n'
        + 'echo "running $count negative control(s)"\n'
        + 'for control in "$@"; do\n'
        + '  echo "--- $control"\n'
        + '  node scripts/check-taxonomy-namespaces.mjs --negative="$control"\n'
        + 'done\n'
        + 'set +f\n',
    });
  }
  if (control === "valid-alternative-spelling-is-accepted") {
    // The inverse of every other control here: this one must produce NO failure. A gate that only
    // ever proves it can reject cannot show that it accepts the right things, and rejecting a
    // correct implementation is exactly how the predicate this replaces blocked the repair.
    loops.push({
      workflow: "a11y-browser.yml", job: "navigation-negative-controls", step: "A valid alternative spelling",
      script: "scripts/check-taxonomy-namespaces.mjs",
      run: 'controls=$(node scripts/check-taxonomy-namespaces.mjs --list-negatives)\n'
        + 'mapfile -t listed <<< "$controls"\n'
        + 'names=()\n'
        + 'for n in "${listed[@]}"; do t=$(printf \'%s\' "$n" | tr -d \'[:space:]\'); [ -n "$t" ] && names+=("$t"); done\n'
        + 'count=${#names[@]}\n'
        + 'if [ "$count" -lt 1 ]; then echo "no negative controls were listed"; exit 1; fi\n'
        + 'echo "running $count negative control(s)"\n'
        + 'passed=0\n'
        + 'for control in "${names[@]}"; do\n'
        + '  echo "--- $control"\n'
        + '  out=$(node scripts/check-taxonomy-namespaces.mjs --negative="$control")\n'
        + '  printf \'%s\\n\' "$out"\n'
        + '  case "$out" in *"PASS: negative control $control"*) passed=$((passed+1)) ;; esac\n'
        + 'done\n'
        + 'if [ "$passed" -ne "$count" ]; then echo "only $passed of $count controls reported PASS"; exit 1; fi\n',
    });
  }
  if (control === "loop-lists-but-never-invokes") {
    loops.push({
      workflow: "a11y-browser.yml", job: "navigation-negative-controls", step: "A loop that logs instead of running",
      script: "scripts/check-taxonomy-namespaces.mjs",
      run: 'controls=$(node scripts/check-taxonomy-namespaces.mjs --list-negatives)\n'
        + 'count=$(printf \'%s\\n\' "$controls" | grep -c . || true)\n'
        + 'if [ "$count" -lt 1 ]; then echo "no negative controls were listed"; exit 1; fi\n'
        + 'for control in $controls; do\n  echo "--- $control"\ndone\n',
    });
  }
  if (control === "loop-repeats-one-control") {
    // Sound in every other respect, so only the identity of what ran can reject it. The fixed id is
    // the first listed one, which makes it a real control and not an unlisted invocation.
    loops.push({
      workflow: "a11y-browser.yml", job: "navigation-negative-controls", step: "A loop that repeats its first control",
      script: "scripts/check-taxonomy-namespaces.mjs",
      run: 'controls=$(node scripts/check-taxonomy-namespaces.mjs --list-negatives)\n'
        + 'mapfile -t ids < <(printf \'%s\\n\' "$controls" | tr -s \'[:space:]\' \'\\n\' | sed \'/^$/d\')\n'
        + 'if [ "${#ids[@]}" -lt 1 ]; then echo "no negative controls were listed"; exit 1; fi\n'
        + 'passed=0\n'
        + 'for control in "${ids[@]}"; do\n'
        + '  out=$(node scripts/check-taxonomy-namespaces.mjs --negative="${ids[0]}")\n'
        + '  case "$out" in *"PASS: negative control"*) passed=$((passed+1)) ;; esac\n'
        + 'done\n'
        + 'if [ "$passed" -ne "${#ids[@]}" ]; then exit 1; fi\n',
    });
  }
  if (control === "matrix-argument-ignores-the-matrix") {
    matrices.push({
      workflow: "native-swiftui.yml", job: "consumer-negative-controls", step: "Negative control: a pinned argument",
      script: "scripts/check-taxonomy-namespaces.mjs",
      controls: [...(controlsByScript.get("scripts/check-taxonomy-namespaces.mjs") ?? [])],
      arg: "missing-import",
      bindings: { CONTROL: "${{ matrix.control }}" },
    });
  }
  if (control === "invocation-sits-after-done") {
    loops.push({
      workflow: "a11y-browser.yml", job: "navigation-negative-controls", step: "A loop whose call sits after done",
      script: "scripts/check-taxonomy-namespaces.mjs",
      run: 'controls=$(node scripts/check-taxonomy-namespaces.mjs --list-negatives)\n'
        + 'count=$(printf \'%s\\n\' "$controls" | grep -c . || true)\n'
        + 'if [ "$count" -lt 1 ]; then echo "no negative controls were listed"; exit 1; fi\n'
        + 'for control in $controls; do\n  echo "--- $control"\ndone\n'
        + 'node scripts/check-taxonomy-namespaces.mjs --negative="$control"\n',
    });
  }
  if (control === "env-binding-collapses-the-matrix") {
    matrices.push({
      workflow: "native-swiftui.yml", job: "consumer-negative-controls", step: "Negative control: a collapsing binding",
      script: "scripts/check-taxonomy-namespaces.mjs",
      controls: [...(controlsByScript.get("scripts/check-taxonomy-namespaces.mjs") ?? [])],
      arg: '"$CONTROL"',
      bindings: { CONTROL: "${{ matrix.control && 'missing-import' }}" },
    });
  }
  // driver-invokes-its-controls
  //
  // Discovery proves a step NAMES a registry. It does not prove the step runs its controls, and
  // Codex's review of `62ae2061` reproduced both ways that gap reads as green: a loop that captures
  // the list, guards the count and logs each id but never invokes anything, and a matrix step whose
  // argument is a literal control id, so all seven cells run the same one. Both left every control
  // unexecuted with this gate passing, which is #516 one level up — the driver exists, the
  // execution does not.
  const executes = [];
  for (const loop of loops) {
    const where = `${loop.workflow} job ${loop.job} step "${loop.step}"`;
    // Measured, not matched. The probe gave the step a listing of known identifiers and recorded
    // every invocation the step made; one invocation per listed identifier is what execution means.
    // The chain this replaces — find the `for` variable, pair its `done`, then look for that
    // variable inside an argument — is a third spelling test, and it reported two valid loops
    // (a `mapfile` array and a counted `while read`) as invoking nothing at all.
    const { executionWhy } = loopShape(loop.run, loop.script);
    if (!executionWhy) { executes.push(loop); continue; }
    fail("driver-invokes-its-controls", `${where} lists ${loop.script}'s controls but does not run them: ${executionWhy}`);
  }
  for (const m of matrices) {
    if (m.unrecognisedMatrix) {
      fail("matrix-matches-registry", `${m.workflow} job ${m.job} drives ${m.script} from a matrix this check cannot evaluate: ${m.unrecognisedMatrix}`);
      continue;
    }
    const verdict = tracesToMatrixControl(m.arg, m.bindings, m.run ?? "");
    if (verdict.ok) { executes.push(m); continue; }
    fail("driver-invokes-its-controls", `${m.workflow} job ${m.job} step "${m.step}" invokes ${m.script} --negative=${m.arg}, and ${verdict.why}, so all ${m.controls.length} cells would run the same control`);
  }

  // registry-has-a-driver
  const driven = new Set(executes.map((d) => d.script));
  if (control === "registry-driven-nowhere") driven.delete("scripts/check-taxonomy-namespaces.mjs");
  if (control === "heredoc-payload-counts-as-a-driver") {
    // The shape Codex reproduced against `ab8251b6`: the step prints the command from a heredoc.
    // Asserted through the real detector, so this control fails if `invocations()` ever stops
    // carrying heredoc state across lines.
    const printed = invocations(
      'cat <<\'EOF\'\nnode scripts/check-taxonomy-namespaces.mjs --negative="$CONTROL"\nEOF\n',
      /(\S+\.mjs)\s+--negative=/g,
    );
    if (printed.length === 0) driven.delete("scripts/check-taxonomy-namespaces.mjs");
  }
  if (control === "mentioned-not-invoked") {
    // What `invocations()` must refuse: the step prints the command instead of running it. Asserted
    // through the real detector rather than by deleting from the set, so this control fails if
    // `invocations()` ever goes back to matching text.
    const echoed = invocations('echo node scripts/check-taxonomy-namespaces.mjs --negative="$CONTROL"\n', /(\S+\.mjs)\s+--negative=/g);
    if (echoed.length === 0) driven.delete("scripts/check-taxonomy-namespaces.mjs");
  }
  const orphans = control === "stale-orphan-exception"
    // A registry that IS driven, claimed as an orphan. check-taxonomy-namespaces is driven by
    // ci.yml on `6b1c990e`, so this is the real stale shape and not an invented one.
    ? [...ORPHANED_REGISTRY_EXCEPTIONS, { script: "scripts/check-taxonomy-namespaces.mjs", why: "claimed as undriven while ci.yml drives it" }]
    : ORPHANED_REGISTRY_EXCEPTIONS;
  const orphaned = new Set(orphans.map((o) => o.script));
  for (const script of registries) {
    if (orphaned.has(script)) continue;
    if (!driven.has(script)) {
      fail("registry-has-a-driver", `${script} declares ${controlsByScript.get(script)?.length ?? 0} negative control(s) and is driven by no workflow step; they never execute`);
    }
  }

  // loop-shape-guarded
  //
  // Each control below injects a SITE into `loops` and lets the rule judge it, rather than
  // recording the expected failure itself. Codex's exact-head review of `a807ea89` found the
  // version that recorded it: `unguarded-loop-appears` passed even with the whole rule deleted, so
  // the central fail-open check had no working control while CI reported that control as green —
  // the exact shape of defect this gate exists to catch, inside the gate.
  if (control === "unguarded-loop-appears") {
    loops.push({
      workflow: "a11y-browser.yml", job: "navigation-negative-controls", step: "A newly added negative-control loop",
      script: "scripts/check-taxonomy-namespaces.mjs",
      run: 'for control in $(node scripts/check-taxonomy-namespaces.mjs --list-negatives); do\n  node scripts/check-taxonomy-namespaces.mjs --negative="$control"\ndone\n',
    });
  }
  if (control === "warning-only-guard") {
    loops.push({
      workflow: "a11y-browser.yml", job: "navigation-negative-controls", step: "A loop that warns instead of exiting",
      script: "scripts/check-taxonomy-namespaces.mjs",
      run: 'controls=$(node scripts/check-taxonomy-namespaces.mjs --list-negatives)\n'
        + 'count=$(printf \'%s\\n\' "$controls" | grep -c . || true)\n'
        + 'if [ "$count" -lt 1 ]; then echo "warning: no negative controls were listed"; fi\n'
        + 'for control in $controls; do\n'
        + '  node scripts/check-taxonomy-namespaces.mjs --negative="$control" || exit 1\n'
        + 'done\n',
    });
  }
  if (control === "exception-leaks-to-another-job") {
    // The SAME script as the first exception entry, bare, in a different job of the same workflow.
    loops.push({
      workflow: "ci.yml", job: "a-second-job", step: "Native publish preflight: negative controls",
      script: "scripts/check-native-publish-preflight.mjs",
      run: 'for control in $(node scripts/check-native-publish-preflight.mjs --list-negatives); do\n  node scripts/check-native-publish-preflight.mjs --negative="$control"\ndone\n',
    });
  }

  const siteKey = (s) => `${s.workflow}::${s.job}::${s.step}::${s.script}`;
  const excepted = new Set(exceptions.map(siteKey));
  for (const loop of loops) {
    const { shape, why } = loopShape(loop.run, loop.script);
    if (shape === "guarded") continue;
    if (excepted.has(siteKey(loop))) continue;
    fail("loop-shape-guarded", `${loop.workflow} job ${loop.job} step "${loop.step}" drives ${loop.script} with a loop that fails open — ${why}. Fix the behaviour, not the spelling: any block that satisfies every arm passes, however it is written`);
  }

  // matrix-matches-registry
  for (const m of matrices) {
    // A matrix whose effective set could not be established is already reported by name; comparing
    // an empty set against the registry here would add a second, misleading "never runs" line.
    if (m.unrecognisedMatrix) continue;
    let listed = [...(controlsByScript.get(m.script) ?? [])];
    let declared = [...m.controls];
    if (control === "matrix-drops-a-control" && m.script === "scripts/adoption/swiftui-consumer.mjs") declared = declared.slice(1);
    if (control === "matrix-invents-a-control" && m.script === "scripts/adoption/swiftui-consumer.mjs") declared = [...declared, "a-control-the-script-never-heard-of"];
    if (listed.length === 0) continue; // already reported by registry-non-empty
    const missing = listed.filter((c) => !declared.includes(c));
    const extra = declared.filter((c) => !listed.includes(c));
    if (missing.length) {
      fail("matrix-matches-registry", `${m.workflow} job ${m.job} never runs ${m.script}'s control(s) ${missing.join(", ")}; the matrix is a second copy of the registry and has fallen behind it`);
    }
    if (extra.length) {
      fail("matrix-matches-registry", `${m.workflow} job ${m.job} names ${m.script} control(s) ${extra.join(", ")} that the script does not declare; the step would fail for the wrong reason`);
    }
  }

  // orphans-are-live
  for (const o of orphans) {
    if (!registries.includes(o.script)) {
      fail("orphans-are-live", `the orphan exception for ${o.script} names a script that no longer declares negative controls; delete it from ORPHANED_REGISTRY_EXCEPTIONS`);
      continue;
    }
    if (driven.has(o.script)) {
      fail("orphans-are-live", `${o.script} is driven by a workflow now, so its orphan exception has expired; delete that line from ORPHANED_REGISTRY_EXCEPTIONS`);
    }
  }

  // exceptions-are-live
  for (const e of exceptions) {
    const site = loops.find((l) => siteKey(l) === siteKey(e));
    if (!site) {
      fail("exceptions-are-live", `the exception for ${e.script} in ${e.workflow} job ${e.job} step "${e.step}" names a loop that no longer exists there; delete it from UNGUARDED_LOOP_EXCEPTIONS (it was waiting on ${e.owner})`);
      continue;
    }
    if (loopShape(site.run, site.script).shape === "guarded") {
      fail("exceptions-are-live", `${e.script} in ${e.workflow} job ${e.job} step "${e.step}" is guarded now, so its exception has expired; delete that line from UNGUARDED_LOOP_EXCEPTIONS (it was waiting on ${e.owner})`);
    }
  }

  return { registries, loops, matrices };
}

// ── Entry ────────────────────────────────────────────────────────────────────

if (negativeId) {
  const spec = NEGATIVES[negativeId];
  // A rejection means nothing unless the unmutated tree is clean: on a tree that already fails,
  // every control "succeeds" without the mutation doing anything. #673's runner checks this
  // precondition and this one did not, so a non-zero exit for an unrelated reason read as a
  // demonstration. rc 3 says DID-NOT-RUN, which is not a violation and must not be reported as one.
  run();
  if (failures.length > 0) {
    console.error(`DID-NOT-RUN: negative control ${negativeId} cannot be judged — the unmutated tree already fails, so a rejection would prove nothing:`);
    for (const f of failures) console.error(`  [${f.rule}] ${f.message}`);
    process.exit(3);
  }
  failures.length = 0;

  run({ control: negativeId });

  // An acceptance control asserts the opposite of the rest: the mutation is a VALID alternative and
  // the check must stay green over it.
  if (spec.accepts) {
    if (failures.length > 0) {
      console.error(`FAIL: negative control ${negativeId} must be ACCEPTED, and the check rejected it:`);
      for (const f of failures) console.error(`  [${f.rule}] ${f.message}`);
      process.exit(1);
    }
    console.log(`PASS: negative control ${negativeId} is accepted as expected — ${spec.why}`);
    process.exit(0);
  }

  const expected = spec.breaks;
  const broke = failures.filter((f) => f.rule === expected);
  if (broke.length === 0) {
    console.error(`FAIL: negative control ${negativeId} did not break ${expected}.`);
    for (const f of failures) console.error(`  (it broke ${f.rule} instead: ${f.message})`);
    process.exit(1);
  }
  console.log(`PASS: negative control ${negativeId} breaks ${expected} as expected — ${spec.why}`);
  for (const f of broke) console.log(`  ${f.message}`);
  process.exit(0);
}

const { registries, loops, matrices } = run();
if (failures.length) {
  for (const f of failures) console.error(`FAIL [${f.rule}] ${f.message}`);
  process.exit(1);
}
console.log(
  `ok — ${registries.length} negative-control registr${registries.length === 1 ? "y" : "ies"}, ` +
    `${loops.length} loop driver(s), ${matrices.length} matrix driver(s), ` +
    `${UNGUARDED_LOOP_EXCEPTIONS.length + ORPHANED_REGISTRY_EXCEPTIONS.length} documented exception(s)`,
);
for (const e of UNGUARDED_LOOP_EXCEPTIONS) console.log(`  unguarded loop: ${e.script} in ${e.workflow} job ${e.job} step "${e.step}", until ${e.owner} merges`);
for (const o of ORPHANED_REGISTRY_EXCEPTIONS) console.log(`  driven by nothing: ${o.script} — ${o.why}`);
