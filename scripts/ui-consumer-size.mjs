#!/usr/bin/env node
/**
 * ui-consumer-size.mjs — what importing from @kinetixui/ui costs a Next.js app, measured on the packed package.
 *
 *   node scripts/ui-consumer-size.mjs            measure and print
 *   node scripts/ui-consumer-size.mjs --check    also fail over packages/ui/size-budgets.json
 *   options: --out <file.json>   --keep <dir>   --dist <dir>   --graph <dir>
 *
 * The library is the tarball `pnpm pack` produces, not the workspace, so `files`, `exports` and `sideEffects`
 * are the published ones. It is unpacked next to links to the dependencies this workspace already installed:
 * nothing is downloaded, so this is not a clean-install test. `pnpm release:preflight` is that test.
 *
 * Three production builds of scripts/fixtures/ui-consumer, because Next treats them differently:
 *
 *   single      one server page with one Button, and nothing else in the app
 *   shared      every page in one app. `dist/index.js` is one client boundary, so all *server* pages that
 *               import from it load the same set: whatever any of them uses. Client pages load only their own.
 *   optimized   the same app with `optimizePackageImports: ["@kinetixui/ui"]`, which gives each page its own set
 *
 * A route's size is the sum of its client JavaScript files from Next's app build manifest, each gzipped at
 * level 9. `none` is the same app without KinetixUI, so `added` is what the library and its dependencies cost.
 *
 * `--check` reads the limits before it builds anything. What counts as a valid limit and a valid measurement is in
 * ui-consumer-size-rules.mjs.
 *
 * `--dist` replaces the packed dist, so a control can measure a differently built library.
 *
 * `--graph` takes the dependencies from a folder where `npm ci` was run, instead of from this workspace. The limits
 * describe this workspace's versions, and a new install gets newer ones: scripts/fixtures/ui-size-graphs explains.
 */
import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { gzipSync } from "node:zlib";
import { BASELINE, budgetProblems, pageFiles, sizeProblems } from "./ui-consumer-size-rules.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const fixture = join(root, "scripts/fixtures/ui-consumer");
const args = process.argv.slice(2);
const option = (name) => (args.includes(name) ? resolve(args[args.indexOf(name) + 1]) : undefined);
const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const env = {
  ...process.env,
  NODE_ENV: "production",
  NEXT_TELEMETRY_DISABLED: "1",
  // `pnpm pack` must not decide to install anything.
  pnpm_config_verify_deps_before_run: "false",
};
const run = async (command, params, cwd, extra = {}) => {
  try {
    await promisify(execFile)(command, params, { cwd, env: { ...env, ...extra }, maxBuffer: 1 << 26 });
  } catch (error) {
    throw new Error(`${command} ${params.join(" ")}\n${error.stdout ?? ""}${error.stderr || error.message}`);
  }
};

const check = args.includes("--check");
const budgets = check ? json(join(root, "packages/ui/size-budgets.json")).addedGzipBytes : {};
const pagesOf = (app) => readdirSync(join(app, "app"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();
const single = [BASELINE, "button"];
if (check) {
  const invalid = budgetProblems(budgets, { single, shared: pagesOf(fixture), optimized: pagesOf(fixture) });
  if (invalid.length) {
    console.error(`ui-consumer-size FAILED\n${invalid.map((problem) => `  ✗ ${problem}`).join("\n")}`);
    process.exit(1);
  }
}

const work = option("--keep") ?? mkdtempSync(join(tmpdir(), "kinetixui-consumer-size-"));
rmSync(work, { recursive: true, force: true });

// One packed library, resolved by all three apps through the shared parent node_modules.
const modules = join(work, "node_modules");
for (const dir of ["tokens", "ui"]) {
  const packed = join(work, "packed", dir);
  mkdirSync(packed, { recursive: true });
  await run("pnpm", ["pack", "--pack-destination", packed], join(root, "packages", dir));
  mkdirSync(join(modules, "@kinetixui", dir), { recursive: true });
  await run("tar", ["-xzf", join(packed, readdirSync(packed)[0]), "-C", join(modules, "@kinetixui", dir), "--strip-components=1"]);
}
const library = join(modules, "@kinetixui/ui");
if (option("--dist")) {
  rmSync(join(library, "dist"), { recursive: true });
  cpSync(option("--dist"), join(library, "dist"), { recursive: true });
}
const manifest = json(join(library, "package.json"));
const link = (name, target) => {
  const path = join(modules, name);
  mkdirSync(dirname(path), { recursive: true });
  if (!existsSync(path)) symlinkSync(realpathSync(target), path);
};
const graph = option("--graph");
const installed = (workspace, name) => join(graph ?? join(root, workspace), "node_modules", name);
for (const name of [...Object.keys(manifest.dependencies), ...Object.keys(manifest.peerDependencies)]) {
  if (!name.startsWith("@kinetixui/")) link(name, installed("packages/ui", name));
}
for (const name of ["next", "tailwindcss", "postcss"]) link(name, installed("apps/web", name));

const problems = [];

// `optimizePackageImports` sends a server page straight to a component module, so each needs its own boundary.
const directive = /^\s*["']use client["']/;
for (const file of readdirSync(join(library, "src/components")).filter((f) => f.endsWith(".tsx"))) {
  const built = join(library, "dist/components", basename(file).replace(/\.tsx$/, ".js"));
  if (!directive.test(readFileSync(join(library, "src/components", file), "utf8"))) continue;
  if (!existsSync(built)) problems.push(`dist has no module for src/components/${file}`);
  else if (!directive.test(readFileSync(built, "utf8"))) problems.push(`dist/components/${basename(built)} lost its "use client" directive`);
}

async function measure(name, { only, extra }) {
  const app = join(work, name);
  cpSync(fixture, app, { recursive: true });
  if (only) for (const page of pagesOf(app)) if (!only.includes(page)) rmSync(join(app, "app", page), { recursive: true });
  await run(process.execPath, [join(modules, "next/dist/bin/next"), "build"], app, extra);

  const appManifest = json(join(app, ".next/app-build-manifest.json"));
  const routes = {};
  for (const page of pagesOf(app)) {
    const files = pageFiles(appManifest, page);
    routes[page] = { gzip: files.reduce((sum, file) => sum + gzipSync(readFileSync(join(app, ".next", file)), { level: 9 }).length, 0) };
  }
  for (const route of Object.values(routes)) route.added = route.gzip - routes[BASELINE].gzip;
  return [name, routes];
}

const builds = Object.fromEntries(
  await Promise.all([
    measure("single", { only: single }),
    measure("shared", {}),
    measure("optimized", { extra: { KX_OPTIMIZE_IMPORTS: "1" } }),
  ]),
);

const kb = (bytes) => `${(bytes / 1000).toFixed(1)} kB`.padStart(9);
for (const [build, routes] of Object.entries(builds)) {
  console.log(`\n${build}`);
  for (const [page, { gzip, added }] of Object.entries(routes)) {
    const limit = budgets[build]?.[page];
    console.log(`  ${page.padEnd(14)} first load ${kb(gzip)}   added ${kb(added)}${limit === undefined ? "" : `   limit ${kb(limit)}`}`);
  }
  if (check) problems.push(...sizeProblems(build, routes, budgets[build]));
}

const versions = Object.fromEntries(
  ["react", "react-dom", "recharts", "@tanstack/react-table", "react-resizable-panels", "@radix-ui/react-dialog"].map((name) => [name, json(join(modules, name, "package.json")).version]),
);
const result = { graph: graph ? basename(graph) : "workspace", versions, ui: manifest.version, next: json(join(modules, "next/package.json")).version, node: process.version, compression: "gzip -9 per file", builds };
if (option("--out")) writeFileSync(option("--out"), `${JSON.stringify(result, null, 2)}\n`);
if (!option("--keep")) rmSync(work, { recursive: true, force: true });
if (problems.length) {
  console.error(`\nui-consumer-size FAILED\n${problems.map((problem) => `  ✗ ${problem}`).join("\n")}`);
  process.exit(1);
}
