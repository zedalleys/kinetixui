#!/usr/bin/env node
/**
 * ui-tailwind-classes.mjs — a Tailwind `content` entry that names only `dist/index.js` still finds every class.
 *
 *   node scripts/ui-tailwind-classes.mjs --write   list the class names in dist/index.js (part of the package build)
 *   node scripts/ui-tailwind-classes.mjs           compile the CSS both ways and fail when they differ
 *
 * Up to 0.29 the package was one file, so `node_modules/@kinetixui/ui/dist/index.js` was a complete `content` entry
 * and some apps use it. With one file per component the classes live beside the components, and that entry would
 * silently drop most of the styles while the app still builds.
 *
 * Tailwind reads `content` files as text, so the names are listed in comments: no code, no import, nothing for a
 * bundler to keep. The recommended entry is still `dist/**\/*.js`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ui = fileURLToPath(new URL("../packages/ui/", import.meta.url));
const entry = join(ui, "dist/index.js");
const everyModule = join(ui, "dist/**/*.js");
const MARK = "// Tailwind class names used by the components, for `content` entries that name only this file.";

const load = createRequire(join(ui, "package.json"));
const tailwind = load("tailwindcss");
const postcss = createRequire(load.resolve("tailwindcss"))("postcss");
const preset = load("tailwindcss/loadConfig")(join(ui, "tailwind.config.ts"));

/** A class in a selector, as CSS escapes it: `.sm\\:mt-0`, `.\\32xl`, `.p-2\\.5`. */
const CLASS = /\.((?:\\[0-9a-f]{1,6}\s?|\\.|[\w-]|[^\0-\x7f])+)/gi;
const unescape = (name) => name.replace(/\\(?:([0-9a-f]{1,6})\s?|(.))/gi, (_, hex, char) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : char));

/** What Tailwind generates for one `content` entry: the full text of every rule, and the classes they select. */
async function compile(content) {
  const { root } = await postcss([tailwind({ presets: [preset], content: [content] })]).process("@tailwind components; @tailwind utilities;", { from: undefined });
  const rules = new Set();
  const classes = new Set();
  root.walkRules((rule) => {
    const path = [rule.toString()];
    for (let parent = rule.parent; parent?.type === "atrule"; parent = parent.parent) path.unshift(`@${parent.name} ${parent.params}`);
    rules.add(path.join(" | "));
    for (const [, name] of rule.selector.matchAll(CLASS)) classes.add(unescape(name));
  });
  return { rules, classes };
}

const wide = await compile(everyModule);
// A preset or a build that failed to load would leave little to list and nothing to compare.
if (wide.rules.size < 900) throw new Error(`ui-tailwind-classes: dist/**/*.js produced only ${wide.rules.size} rules; build the package first`);

if (process.argv.includes("--write")) {
  const lines = [];
  for (const name of [...wide.classes].sort()) {
    if (lines.length && lines.at(-1).length + name.length < 160) lines[lines.length - 1] += ` ${name}`;
    else lines.push(`// ${name}`);
  }
  writeFileSync(entry, `${readFileSync(entry, "utf8").split(`\n${MARK}`)[0].trimEnd()}\n\n${MARK}\n${lines.join("\n")}\n`);
  console.log(`ui-tailwind-classes — listed ${wide.classes.size} class names in dist/index.js.`);
} else {
  const narrow = await compile(entry);
  const problems = [
    ...[...wide.rules].filter((rule) => !narrow.rules.has(rule)).map((rule) => `missing: ${rule}`),
    ...[...narrow.rules].filter((rule) => !wide.rules.has(rule)).map((rule) => `extra: ${rule}`),
  ];
  console.log(`ui-tailwind-classes — dist/index.js ${narrow.rules.size} rules, dist/**/*.js ${wide.rules.size} rules.`);
  if (problems.length) {
    console.error(`ui-tailwind-classes FAILED\n${problems.slice(0, 20).map((rule) => `  ✗ ${rule.replace(/\s+/g, " ")}`).join("\n")}`);
    process.exit(1);
  }
}
