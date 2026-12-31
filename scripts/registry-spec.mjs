/**
 * How a registry item names an npm package for `kinetixui add` and `shadcn add` to install.
 *
 * Normally the bare name, so a copied component gets the current release. When `@kinetixui/ui` caps a
 * package below a minor version, the bare name would install exactly what the cap keeps out, so the item
 * names the last allowed minor instead: `>=4.14.4 <4.16.0` becomes `~4.15.0`. The form matters. `~` passes
 * the package-spec check in every published CLI, and it has no `<` or `>` for a Windows shell to interpret.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** package name -> range, as `@kinetixui/ui` declares it. */
export function uiRanges(root) {
  const file = join(root, "packages/ui/package.json");
  if (!existsSync(file)) throw new Error(`${file} is missing, so a version cap could not be seen.`);
  return JSON.parse(readFileSync(file, "utf8")).dependencies ?? {};
}

export function registrySpec(name, range = "") {
  if (!range.includes("<")) return name;
  const cap = /^>=\d+\.\d+\.\d+ <(\d+)\.([1-9]\d*)\.0$/.exec(range);
  if (!cap) throw new Error(`${name}: cannot turn the cap "${range}" into a registry version.`);
  return `${name}@~${cap[1]}.${cap[2] - 1}.0`;
}

/** "@scope/name@~1.2.0" -> "@scope/name". */
export const specName = (spec) => spec.replace(/(?!^)@.*$/, "");
