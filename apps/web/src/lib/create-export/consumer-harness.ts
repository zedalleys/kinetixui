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
import { existsSync, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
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
 * Resolve a request path inside `root`, or refuse it.
 *
 * `join(root, decodeURIComponent(request.url))` — what both of these test servers did until
 * M5.19-A3 — hands the caller the filesystem: `/../../etc/passwd` walks straight out, and CodeQL
 * was right to call it a path expression built from user input. Binding to 127.0.0.1 is not a fix.
 * It narrows who can ask; it does not change the answer.
 *
 * Returns `null` for anything that does not land inside `root`. The caller answers that with the
 * same 404 it gives a missing file, so a refusal and a miss are indistinguishable from outside and
 * nothing is disclosed about what exists.
 */
export function resolveWithin(root: string, url: string): string | null {
  const raw = (url || "/").split("?")[0].split("#")[0];
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null; // Malformed percent-encoding, e.g. "/%" or "/%zz".
  }
  if (decoded.includes("\0")) return null;
  const base = resolve(root);
  // The leading "." is what makes an absolute request ("/etc/passwd") relative to the root instead
  // of replacing it, and `resolve` collapses every ".." before anything touches the filesystem.
  const target = resolve(base, `.${decoded.startsWith("/") ? "" : "/"}${decoded}`);
  // `base + sep`, never bare `base`: "/tmp/site-evil" must not pass as a child of "/tmp/site".
  if (target !== base && !target.startsWith(base + sep)) return null;
  // A symlink *inside* the root can still point out of it, and `resolve` cannot see that.
  try {
    const real = realpathSync(target);
    const realBase = realpathSync(base);
    if (real !== realBase && !real.startsWith(realBase + sep)) return null;
  } catch {
    // The target does not exist. The caller's read fails and answers 404 on its own.
  }
  return target;
}

/**
 * Read a file for a request, or refuse — containment enforced at the read itself.
 *
 * `resolveWithin` alone was not enough, and the reason is worth keeping. It decided containment in
 * one function and the caller read the file in another, so the property held at runtime but sat a
 * function call away from the access it protects. CodeQL went on reporting both servers at their
 * `readFileSync`, which was fair: nothing at the point of access established anything.
 *
 * So the check lives here, on the exact string that is about to be opened, and what is opened is
 * the REAL path — `realpathSync` first, then the comparison, then the read of that same resolved
 * value. A symlink cannot be verified and then followed somewhere else, because there is no second
 * resolution between the check and the open.
 */
export function readWithin(root: string, url: string): { file: string; body: Buffer } | null {
  const base = resolve(root);
  const target = resolveWithin(base, url);
  if (target === null) return null;
  let realBase: string;
  let file: string;
  try {
    realBase = realpathSync(base);
    file = realpathSync(target);
  } catch {
    return null; // The root or the target does not exist. The caller answers 404.
  }
  // The guard, at the boundary: `file` is both what was checked and what is read, with nothing in
  // between. `realBase + sep` and not bare `realBase`, so "/tmp/site-evil" is not a child of
  // "/tmp/site".
  if (file !== realBase && !file.startsWith(realBase + sep)) return null;
  return { file, body: readFileSync(file) };
}

export async function serve(directory: string) {
  const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".json": "application/json" };
  const server = createServer((request, response) => {
    const requested = (request.url ?? "/");
    let found: { file: string; body: Buffer } | null = null;
    try {
      found = readWithin(directory, requested === "/" ? "/index.html" : requested);
    } catch {
      found = null; // A directory, a permission error: answered as a miss, like anything else.
    }
    if (found === null) {
      response.writeHead(404).end("not found");
      return;
    }
    response.writeHead(200, { "content-type": types[extname(found.file)] ?? "application/octet-stream" });
    response.end(found.body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  return { origin: `http://127.0.0.1:${port}`, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

