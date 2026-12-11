/**
 * theme-preset.mjs — reading a document's `designSystem.preset` through the decoder that owns it.
 *
 * A Create document carries its design system as a `KX1_…` code, and `packages/create-preset` is
 * the only thing in this repository that knows what one means. That package is TypeScript, so a
 * script cannot simply require it; but it has NO relative imports, which means Node's type
 * stripping can load it as-is. So this module probes for it and uses it when it is there.
 *
 * What it deliberately does not do is decode the code itself. `KX1_` happens to be base64url JSON,
 * and twenty lines here would read it — and then this file would be a second preset decoder,
 * disagreeing with the first one the moment either gains a version, a limit or a normalisation rule.
 * When the canonical decoder cannot be loaded the pipeline says so in a diagnostic instead, which
 * is a fact the reader can act on rather than a guess dressed as a result.
 */
import { join } from "node:path";
import { ROOT } from "./contracts.mjs";

export const DECODER_PATH = join(ROOT, "packages/create-preset/src/index.ts");

let cached;

/** @returns {Promise<{available: boolean, decodePreset?: Function, reason?: string}>} */
export async function loadPresetDecoder({ path = DECODER_PATH } = {}) {
  if (cached && cached.path === path) return cached.value;
  let value;
  try {
    const mod = await import(path);
    value = typeof mod.decodePreset === "function"
      ? { available: true, decodePreset: mod.decodePreset, version: mod.PRESET_VERSION }
      : { available: false, reason: `${path} loaded but exports no decodePreset` };
  } catch (error) {
    // Almost always "this Node did not strip the types". Carry the reason, not a shrug.
    value = { available: false, reason: String(error?.message ?? error).split("\n")[0] };
  }
  cached = { path, value };
  return value;
}

/** Reset the probe. Exists so a test can assert both branches without a fresh process. */
export const forgetPresetDecoder = () => void (cached = undefined);

/**
 * @returns {Promise<{status: "decoded"|"rejected"|"unavailable", config?: object, reason?: string}>}
 */
export async function readPreset(code, options = {}) {
  const decoder = await loadPresetDecoder(options);
  if (!decoder.available) return { status: "unavailable", reason: decoder.reason };
  const result = decoder.decodePreset(String(code ?? ""));
  if (result?.ok) return { status: "decoded", config: result.config };
  return { status: "rejected", reason: result?.error?.message ?? "the canonical decoder rejected this preset" };
}
