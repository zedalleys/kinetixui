/**
 * consumer-harness.ts — the infrastructure a generated application is verified ON, not the thing
 * verified.
 *
 * Extracted unchanged from `consumer.test.ts` when M5.53 Track B added a second consumer suite.
 * Two suites each keeping their own copy of a packing harness is how the two quietly stop testing
 * the same thing, and the sharper risk is the subtler one: the symlinked dependency tree in
 * `installPacked` exists because without it `skipLibCheck` turns an unresolved @radix-ui type into
 * silently weakened props, so a copy that drifted would invent component defects. One copy, imported
 * by both, and `consumer.test.ts`'s own seven tests still passing is what proves the extraction.
 *
 * React, the TypeScript compiler, esbuild and Chromium come from the workspace, because they are the
 * consumer's toolchain and not the thing under test.
 */
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import type { Dirent, Stats } from "node:fs";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { createServer } from "node:http";

const require = createRequire(import.meta.url);
export const ROOT = resolve(process.cwd(), "../..");
export const PACKAGES = ["tokens", "ui"] as const;

/** Pack both packages once and reuse the tarballs; packing is the slow part, not the install. */
export function packArtifacts(into: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of PACKAGES) {
    const printed = execFileSync("npm", ["pack", "--ignore-scripts", "--pack-destination", into], {
      cwd: join(ROOT, "packages", name),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const file = printed.trim().split("\n").filter((l) => l.endsWith(".tgz")).pop();
    if (!file) throw new Error(`npm pack printed no tarball for ${name}: ${printed}`);
    out[name] = join(into, file);
  }
  return out;
}

export function installPacked(consumer: string, tarballs: Record<string, string>) {
  for (const name of PACKAGES) {
    const target = join(consumer, "node_modules/@kinetixui", name);
    mkdirSync(target, { recursive: true });
    // `--strip-components=1` drops the tarball's own `package/` wrapper: what lands is exactly the
    // published file set, nothing more. An unpublished file is therefore absent, which is the point.
    execFileSync("tar", ["-xzf", tarballs[name], "-C", target, "--strip-components=1"], { stdio: "pipe" });
    // The tarball carries the package's FILES, not its dependency tree. `npm install` would nest
    // the declared dependencies under it; here they come from the workspace's own installed tree,
    // which is the same set at the same versions. Without this the package's type declarations
    // reference @radix-ui types that cannot resolve, and `skipLibCheck` turns that into silently
    // weakened props rather than an error — the first run of this test "found" a Tabs defect that
    // was really an unresolved `typeof TabsPrimitive.List`.
    const deps = join(ROOT, "packages", name, "node_modules");
    if (existsSync(deps)) {
      try { symlinkSync(deps, join(target, "node_modules")); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; }
    }
  }
}

export function linkToolchain(consumer: string) {
  mkdirSync(join(consumer, "node_modules/@types"), { recursive: true });
  for (const name of ["react", "react-dom", "@types/react", "@types/react-dom"]) {
    try {
      symlinkSync(dirname(require.resolve(`${name}/package.json`)), join(consumer, "node_modules", name));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
}


export const typecheck = (consumer: string) =>
  execFileSync(process.execPath, [require.resolve("typescript/bin/tsc"), "--project", join(consumer, "tsconfig.json")], { stdio: "pipe", encoding: "utf8" });

export async function bundle(consumer: string, pages: number) {
  // Every screen is mounted, not just the first. The exporter emits `Screen1…ScreenN` and leaves
  // routing to the consumer; a harness that renders only `Screen1` silently stops verifying every
  // node on every later page — which is exactly how the Input on page 2 went unchecked at first.
  const names = Array.from({ length: pages }, (_, i) => `Screen${i + 1}`);
  writeFileSync(join(consumer, "main.tsx"),
    `import React from "react";\nimport { createRoot } from "react-dom/client";\nimport { ${names.join(", ")} } from "./design";\nimport "@kinetixui/tokens/css";\nimport "@kinetixui/tokens/css/extras";\ncreateRoot(document.getElementById("root")!).render(<>${names.map((n) => `<${n} />`).join("")}</>);\n`);
  const viteRequire = createRequire(require.resolve("vite/package.json"));
  const esbuild = viteRequire("esbuild") as { build: (options: object) => Promise<unknown> };
  await esbuild.build({
    entryPoints: [join(consumer, "main.tsx")],
    bundle: true,
    outfile: join(consumer, "bundle.js"),
    platform: "browser",
    format: "esm",
    jsx: "automatic",
    loader: { ".css": "css" },
    define: { "process.env.NODE_ENV": '"production"' },
  });
  writeFileSync(join(consumer, "index.html"),
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Generated KinetixUI application</title><link rel="stylesheet" href="bundle.css"></head><body><main id="root" style="padding:24px"></main><script type="module" src="bundle.js"></script></body></html>');
}

/**
 * A one-file static server. An ES module loaded from `file://` is blocked by CORS — "only supported
 * for protocol schemes: chrome, data, http, https" — so a `file://` render proves nothing about a
 * bundle. Serving over http is what makes the render a render.
 */
/**
 * The static-file allowlist, and why the servers below no longer build a path at all.
 *
 * These two test servers started as `join(root, decodeURIComponent(request.url))`, which handed the
 * caller the filesystem. Containment checks were added, then moved to sit immediately before the
 * read; both were effective at runtime, and CodeQL went on reporting the `readFileSync` either way,
 * because a request value still reached a path expression and the comparison that made it safe was
 * against a computed prefix the analyser does not model.
 *
 * So the request no longer determines a path. The root is walked once, every file inside it is
 * recorded under the URL it answers, and a request can only SELECT an entry that is already there.
 * The path handed to `readFileSync` comes from `readdirSync`; the request contributes a map key and
 * nothing else. There is no traversal to reason about, because there is nothing to traverse.
 *
 * This is an allowlist, not a sanitiser, and the difference is the point: a sanitiser has to be
 * right about every hostile input anyone can think of, while an allowlist only has to be right
 * about the files that exist.
 */

/** A bound on the walk, so a pathological tree cannot turn a test server into a memory problem. */
export const ALLOWLIST_LIMIT = 2000;

export type AllowlistEntry = { file: string };

/**
 * Walk `root` and record every regular file inside it, keyed by the URL path it answers.
 *
 * Canonical containment is checked per entry with `realpathSync`, so a symlink pointing out of the
 * root is simply never recorded — there is no request that could reach it. Directory symlinks are
 * followed only within the root, and a visited set keeps a loop finite. A key that two different
 * files would answer is dropped rather than resolved arbitrarily.
 */
export function buildAllowlist(root: string): Map<string, AllowlistEntry> {
  const entries = new Map<string, AllowlistEntry>();
  const conflicting = new Set<string>();
  let realRoot: string;
  try {
    realRoot = realpathSync(resolve(root));
  } catch {
    return entries; // No root, no entries. Every request then misses.
  }
  const inside = (candidate: string) => candidate === realRoot || candidate.startsWith(realRoot + sep);
  const seen = new Set<string>();
  const walk = (directory: string) => {
    if (seen.has(directory) || entries.size >= ALLOWLIST_LIMIT) return;
    seen.add(directory);
    let listing: Dirent[];
    try {
      listing = readdirSync(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const item of listing) {
      if (entries.size >= ALLOWLIST_LIMIT) return;
      let real: string;
      let stats: Stats;
      try {
        real = realpathSync(join(directory, item.name));
        stats = statSync(real);
      } catch {
        continue; // A broken symlink, or something that vanished mid-walk.
      }
      if (!inside(real)) continue; // A link out of the root is never recorded.
      if (stats.isDirectory()) {
        walk(real);
        continue;
      }
      if (!stats.isFile()) continue; // Sockets, fifos, devices: not served.
      const key = `/${relative(realRoot, real).split(sep).join("/")}`;
      const existing = entries.get(key);
      if (existing !== undefined && existing.file !== real) {
        // Two different files answering one URL is ambiguous; serve neither.
        entries.delete(key);
        conflicting.add(key);
        continue;
      }
      if (conflicting.has(key)) continue;
      entries.set(key, { file: real });
    }
  };
  walk(realRoot);
  return entries;
}

/**
 * The key a request selects, or `null` if it cannot select anything.
 *
 * Only string work happens here: the query and fragment are dropped, the value is decoded once, and
 * `/` means `/index.html`. No path is joined, resolved or normalised, so nothing here can be made to
 * point anywhere.
 */
export function requestKey(url: string | undefined): string | null {
  const raw = (url ?? "/").split("?")[0].split("#")[0];
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null; // Malformed percent-encoding selects nothing.
  }
  if (decoded.includes("\0")) return null;
  return decoded === "/" ? "/index.html" : decoded;
}

export async function serve(directory: string) {
  const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".json": "application/json" };
  // Built on first use, and rebuilt once on a miss, so a file written after the server started is
  // still served without the request ever contributing to a path.
  let allowed: Map<string, AllowlistEntry> | null = null;
  const select = (key: string) => {
    if (allowed === null) allowed = buildAllowlist(directory);
    const hit = allowed.get(key);
    if (hit !== undefined) return hit;
    allowed = buildAllowlist(directory);
    return allowed.get(key);
  };
  const server = createServer((request, response) => {
    const key = requestKey(request.url);
    const entry = key === null ? undefined : select(key);
    if (entry === undefined) {
      response.writeHead(404).end("not found");
      return;
    }
    let body: Buffer;
    try {
      // `entry.file` came from the walk, never from the request.
      body = readFileSync(entry.file);
    } catch {
      response.writeHead(404).end("not found");
      return;
    }
    response.writeHead(200, { "content-type": types[extname(entry.file)] ?? "application/octet-stream" });
    response.end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  return { origin: `http://127.0.0.1:${port}`, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

