// @vitest-environment node
/**
 * consumer.test.ts — the generated application, built and rendered as a stranger would receive it.
 *
 * This is deliberately not a snapshot test. A string comparison proves the exporter is consistent
 * with itself; it cannot tell you the generated source imports symbols that exist, typechecks under
 * a consumer's own compiler, bundles, or paints anything. So each of those is done for real.
 *
 * It differs from the recovered fixture in #575 in one way that matters: #575 symlinks
 * `packages/ui` and `packages/tokens` straight from the workspace, which means the generated app is
 * compiled against the source tree rather than against what `npm publish` would send. Here both
 * packages are PACKED with `npm pack` and the tarballs are extracted into the consumer's
 * node_modules, so the `files` allowlist and the `exports` map are part of what is being tested —
 * a component that exists in src but is missing from dist fails here and passes there.
 *
 * React, the TypeScript compiler, esbuild, Tailwind and Chromium come from the workspace, because
 * they are the consumer's toolchain and not the thing under test.
 */
import { beforeAll, expect, it, describe } from "vitest";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { extname } from "node:path";
import { buildBlueprint } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check } from "../../../../../scripts/create-engines/contracts.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { exportToReact } from "./adapter";
import { exportableProvider } from "./provider";

const require = createRequire(import.meta.url);
const ROOT = resolve(process.cwd(), "../..");
const PACKAGES = ["tokens", "ui"] as const;

/** Pack both packages once and reuse the tarballs; packing is the slow part, not the install. */
function packArtifacts(into: string): Record<string, string> {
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

function installPacked(consumer: string, tarballs: Record<string, string>) {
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

function linkToolchain(consumer: string) {
  mkdirSync(join(consumer, "node_modules/@types"), { recursive: true });
  for (const name of ["react", "react-dom", "@types/react", "@types/react-dom"]) {
    try {
      symlinkSync(dirname(require.resolve(`${name}/package.json`)), join(consumer, "node_modules", name));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
}

type Built = { consumer: string; source: string; theme: string; doc: Record<string, unknown> };

function buildConsumer(brief: string, tarballs: Record<string, string>, mutate?: (source: string) => string): Built {
  const { doc } = buildBlueprint({ brief, provider: exportableProvider() });
  expect(check(doc).ok, "the blueprint must satisfy the canonical validator before export").toBe(true);
  const audit = inspect(doc);
  expect(audit.findings.filter((f: { severity: string }) => f.severity === "blocking")).toEqual([]);

  const outcome = exportToReact(doc);
  if (outcome.status !== "exported") throw new Error(`export refused: ${outcome.diagnostics.map((d) => d.code).join(", ")}`);

  const consumer = mkdtempSync(join(tmpdir(), "kinetix-m552-consumer-"));
  installPacked(consumer, tarballs);
  linkToolchain(consumer);
  const source = mutate ? mutate(outcome.output.source) : outcome.output.source;
  writeFileSync(join(consumer, "design.tsx"), source);
  writeFileSync(join(consumer, "theme.css"), outcome.output.theme);
  writeFileSync(join(consumer, "README.md"), outcome.output.readme);
  writeFileSync(join(consumer, "document.json"), JSON.stringify(doc, null, 2));
  writeFileSync(join(consumer, "package.json"), JSON.stringify({ name: "kinetix-m552-consumer", private: true, version: "0.0.0", type: "module" }));
  writeFileSync(join(consumer, "tsconfig.json"), JSON.stringify({
    compilerOptions: { strict: true, target: "ES2022", module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx", skipLibCheck: true, esModuleInterop: true, noEmit: true },
    files: ["design.tsx"],
  }));
  return { consumer, source, theme: outcome.output.theme, doc };
}

/** Every prop the exporter turns into visible text. Derived from the document, never hardcoded. */
const VISIBLE_PROPS = ["text", "title", "description", "label", "firstLabel", "secondLabel", "firstContent"];
export function visibleStrings(doc: Record<string, unknown>): string[] {
  const found = new Set<string>();
  const walk = (node: Record<string, unknown>) => {
    for (const key of VISIBLE_PROPS) {
      const value = (node.props as Record<string, unknown> | undefined)?.[key];
      if (typeof value === "string" && value.trim()) found.add(value);
    }
    for (const child of (node.children as Record<string, unknown>[]) ?? []) walk(child);
  };
  for (const page of (doc.pages as { root?: Record<string, unknown> }[]) ?? []) if (page.root) walk(page.root);
  return [...found];
}

const typecheck = (consumer: string) =>
  execFileSync(process.execPath, [require.resolve("typescript/bin/tsc"), "--project", join(consumer, "tsconfig.json")], { stdio: "pipe", encoding: "utf8" });

async function bundle(consumer: string, pages: number) {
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
async function serve(directory: string) {
  const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".json": "application/json" };
  const server = createServer((request, response) => {
    const file = join(directory, (request.url ?? "/") === "/" ? "index.html" : decodeURIComponent((request.url ?? "/").split("?")[0]));
    try {
      const body = readFileSync(file);
      response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" });
      response.end(body);
    } catch {
      response.writeHead(404).end("not found");
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  return { origin: `http://127.0.0.1:${port}`, close: () => new Promise<void>((resolve) => server.close(() => resolve())) };
}

let tarballs: Record<string, string>;
const packDir = mkdtempSync(join(tmpdir(), "kinetix-m552-pack-"));

// Packing happens in beforeAll rather than in a test of its own, so that running one test by name
// cannot leave the others building against tarballs that were never made.
beforeAll(() => { tarballs = packArtifacts(packDir); }, 180_000);

describe("the generated application is built the way a consumer would build it", () => {
  it("packs both KinetixUI packages as real tarballs", () => {
    for (const name of PACKAGES) expect(readFileSync(tarballs[name]).byteLength).toBeGreaterThan(1000);
  });

  it("typechecks the generated source against the packed artifacts", () => {
    const { consumer, source } = buildConsumer("a commerce storefront shop", tarballs);
    try {
      expect(source).toContain('from "@kinetixui/ui"');
      expect(source).not.toContain("@/");
      expect(() => typecheck(consumer)).not.toThrow();
    } finally { rmSync(consumer, { recursive: true, force: true }); }
  }, 180_000);

  it("bundles and renders the generated application in a real browser", async () => {
    const { consumer, doc } = buildConsumer("an education learning dashboard for a school", tarballs);
    try {
      typecheck(consumer);
      await bundle(consumer, (doc.pages as unknown[]).length);
      const { chromium } = await import("playwright");
      const site = await serve(consumer);
      const browser = await chromium.launch();
      try {
        const page = await browser.newPage();
        const failures: string[] = [];
        page.on("pageerror", (error) => failures.push(String(error)));
        page.on("console", (message) => { if (message.type() === "error") failures.push(message.text()); });
        await page.goto(`${site.origin}/index.html`);
        try {
          await page.waitForSelector("#root *", { timeout: 15_000 });
        } catch (error) {
          // A bare selector timeout says only that nothing appeared. What a reader needs is why,
          // so the page's own errors are folded into the failure rather than left in the log.
          throw new Error(`nothing rendered into #root. page errors: ${failures.join(" | ") || "(none)"}`);
        }
        const text = await page.locator("#root").innerText();
        const html = await page.locator("#root").innerHTML();
        writeFileSync(join(packDir, "rendered.txt"), `${text}\n\n---\n${html.slice(0, 2000)}`);
        await page.screenshot({ path: join(packDir, "rendered.png"), fullPage: true });
        // The props the provider chose must be the words on the screen. That is the whole chain —
        // brief, blueprint, validation, audit, export, packed artifact, bundle, paint — rather than
        // an assertion that *something* rendered, which a blank styled div would also satisfy.
        for (const expected of visibleStrings(doc)) {
          expect(text, `"${expected}" came from the blueprint but is not on the page`).toContain(expected);
        }
        expect(html).toContain("kinetix-product");
        // A class from the packed library, not a specific component's: which components a brief
        // yields is the provider's business, and pinning one here made this assert the fixture
        // rather than the styling.
        expect(html).toMatch(/class="[^"]*(?:bg-|text-|border-|rounded-)/);
        expect(failures, `console or page errors: ${failures.join(" | ")}`).toEqual([]);
      } finally { await browser.close(); await site.close(); }
    } finally { rmSync(consumer, { recursive: true, force: true }); }
  }, 300_000);
});

describe("production negative controls — the gates must be the reason, not the luck", () => {
  it("a generated import of a component that does not exist fails the typecheck", () => {
    const { consumer } = buildConsumer("a commerce storefront shop", tarballs, (source) =>
      source.replace(/import \{ ([^}]+) \} from "@kinetixui\/ui";/, 'import { $1, Telepathy } from "@kinetixui/ui";\nconst _use = Telepathy;'),
    );
    try {
      // If this ever stops throwing, the typecheck step has stopped checking and every green run
      // above means nothing. That is the whole purpose of this arm.
      expect(() => typecheck(consumer)).toThrow();
      let message = "";
      try { typecheck(consumer); } catch (error) { message = String((error as { stdout?: string }).stdout ?? error); }
      expect(message).toMatch(/Telepathy/);
    } finally { rmSync(consumer, { recursive: true, force: true }); }
  }, 180_000);

  it("a generated source using a workspace alias fails the typecheck, so an unpublished path cannot pass", () => {
    const { consumer } = buildConsumer("a commerce storefront shop", tarballs, (source) =>
      source.replace('from "@kinetixui/ui"', 'from "@/components/ui"'),
    );
    try {
      expect(() => typecheck(consumer)).toThrow();
    } finally { rmSync(consumer, { recursive: true, force: true }); }
  }, 180_000);

  it("the unmodified source of that same fixture typechecks, so the control is the mutation", () => {
    const { consumer } = buildConsumer("a commerce storefront shop", tarballs);
    try { expect(() => typecheck(consumer)).not.toThrow(); }
    finally { rmSync(consumer, { recursive: true, force: true }); }
  }, 180_000);

  it("a component present in src but absent from the published files would fail here", () => {
    // Not a mutation but a statement of what the packed install buys: the consumer compiles against
    // the tarball's `files`, so `exports`/`files` omissions are errors here and invisible to a
    // fixture that symlinks the workspace. Asserted by checking the install really is the tarball.
    const { consumer } = buildConsumer("a commerce storefront shop", tarballs);
    try {
      const installed = JSON.parse(readFileSync(join(consumer, "node_modules/@kinetixui/ui/package.json"), "utf8"));
      expect(installed.files).toEqual(["dist", "src", "tailwind.config.ts"]);
      expect(existsSync(join(consumer, "node_modules/@kinetixui/ui/dist/index.d.ts"))).toBe(true);
      expect(existsSync(join(consumer, "node_modules/@kinetixui/ui/vitest.config.ts"))).toBe(false);
    } finally { rmSync(consumer, { recursive: true, force: true }); }
  }, 180_000);
});
