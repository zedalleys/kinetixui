/**
 * evidence-levels.mjs — the verification ladder (schema version 2), and the rules that place evidence on it.
 *
 * One module, so gen-verification.mjs decides every component and block level with the same function, and the
 * guardrail tests hold that function rather than a copy of it. Nothing here reads the repository.
 */

/**
 * The evidence ladder, weakest first, shared by components and blocks (schema version 2):
 *
 *   not-implemented   the manifest declares no implementation on this platform.
 *   source            the implementation exists; no CI build records it.
 *   build             a required CI step compiles it.
 *   headless          build, plus interaction AND accessibility asserted by tests CI executes, at least one of
 *                     the two only in a headless environment.
 *   runtime           build, plus interaction AND accessibility both OBSERVED: in a real browser for web, on a
 *                     simulator, emulator or device for native.
 *
 * A level is never borrowed: not from another platform, not from the components a block composes, not from a
 * skipped test or a suite CI does not run. `not-verified` is a reader-side rung for a declared part with no record.
 */
export const EVIDENCE_LEVELS = ["not-implemented", "source", "build", "headless", "runtime"];
/**
 * Environments that observe the running part the way a person would, per platform. Nothing else earns Runtime
 * verified. Keyed by platform because an environment proves something only about the platform it runs: an Android
 * emulator says nothing about React. A native list stays empty until a required CI step runs a suite there.
 */
export const RUNTIME_ENVIRONMENTS = {
  React: ["chromium"],
  Angular: ["chromium"],
  SwiftUI: [],
  Compose: [],
  Flutter: [],
};
/**
 * The runtime environments of one platform. An unlisted platform throws, so a new one cannot be graded by default.
 *
 * @param {string} platform
 * @returns {string[]}
 */
export function runtimeEnvironmentsFor(platform) {
  if (!Object.hasOwn(RUNTIME_ENVIRONMENTS, platform)) throw new Error(`evidence-levels: no runtime environments declared for platform "${platform}"`);
  return RUNTIME_ENVIRONMENTS[platform];
}
/** Environments that execute the assertions without rendering for a person. They earn Headless verified at most. */
export const HEADLESS_ENVIRONMENTS = ["jsdom", "xctest", "robolectric", "flutter_test"];
/** The two kinds a part must hold, both, to rise above Build verified. */
export const TIER_KINDS = ["interaction", "accessibility"];

/**
 * The level that evidence earns. Pure and exported, so the guardrail tests hold the generator to the rule rather
 * than to a copy of it. `interaction` and `accessibility` are the environments that backed each kind.
 *
 * @param {{ platform: string, implemented: boolean, source?: boolean, build: boolean, interaction?: string[], accessibility?: string[] }} evidence
 * @returns {"not-implemented" | "source" | "build" | "headless" | "runtime"}
 */
export function levelFrom({ platform, implemented, source = true, build, interaction = [], accessibility = [] }) {
  const runtime = runtimeEnvironmentsFor(platform);
  if (!implemented) return "not-implemented";
  if (!source || !build) return "source";
  const envs = { interaction, accessibility };
  if (!TIER_KINDS.every((k) => envs[k].length)) return "build";
  return TIER_KINDS.every((k) => envs[k].some((e) => runtime.includes(e))) ? "runtime" : "headless";
}

/**
 * Does a passage skip a test? A skipped test proves nothing, so the whole passage loses its credit. Per language,
 * the framework's own skip forms. Swift's `.disabled(` counts only as a Swift Testing `@Test` trait, since it is also
 * the ordinary SwiftUI view modifier; `skip: true` alone is Dart's, so a browser suite returning `{ skip: true }` is
 * not read as one.
 */
const SKIPS = [
  { files: /\.(?:tsx?|mjs)$/, re: /\b(?:it|test|describe|suite)\.(?:skip|todo|fixme|skipIf|runIf)\b|\bx(?:it|describe|test)\s*\(/ },
  { files: /\.swift$/, re: /\bXCTSkip\w*|@Test\s*\([^\n]*\.disabled\s*\(|\bfunc\s+DISABLED_/ },
  { files: /\.kt$/, re: /@Ignore\b|@Disabled\b|\bassume(?:True|False|That)\s*\(|\bAssume\./ },
  { files: /\.dart$/, re: /\bskip\s*:\s*(?:true|['"])/ },
];
/**
 * @param {string} file
 * @param {string} body
 * @returns {string | null}
 */
export function skipIn(file, body) {
  for (const { files, re } of SKIPS) {
    if (!files.test(file)) continue;
    const m = body.match(re);
    if (m) return m[0];
  }
  return null;
}
