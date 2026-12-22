// @vitest-environment node
/**
 * fixtures.test.ts — the five industry fixtures, each carried to an actual browser.
 *
 * One test per fixture, and each one writes what it produced into an evidence directory: the
 * generated source, the diagnostics, the text the browser painted and a screenshot. That is what
 * makes the per-fixture table in the report something a reader can check rather than take.
 *
 * The briefs are the M5.51 fixtures, unchanged. What changes is the provider: the M5.50 mock draws
 * from the whole catalogue and almost everything it picks is a block, which the Studio model cannot
 * express at all — so a fixture run through it reports a truthful refusal and never reaches a
 * browser. Both are run here, because "this fixture cannot be exported" is one of the outcomes the
 * mission asks each fixture to report, and it is only credible if something actually tried.
 */
import { describe, expect, it } from "vitest";
import { provenanceOf, topLevelRefs } from "./test-support";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { FIXTURES } from "../../../../../scripts/create-engines/fixtures.mjs";
import { buildBlueprint, mockProvider } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check } from "../../../../../scripts/create-engines/contracts.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { compile, inMemoryAdapter } from "../../../../../scripts/create-engines/figma-compiler.mjs";
import { classifyRequirements } from "../../../../../scripts/create-engines/pipeline.mjs";
import { buildAllowlist, requestKey } from "./consumer-harness";
import type { AllowlistEntry } from "./consumer-harness";
import { exportToReact } from "./adapter";
import { exportableProvider } from "./provider";

const require = createRequire(import.meta.url);
const ROOT = resolve(process.cwd(), "../..");
const EVIDENCE = process.env.M552_EVIDENCE ?? join(tmpdir(), "m552-fixture-evidence");
mkdirSync(EVIDENCE, { recursive: true });

const packDir = mkdtempSync(join(tmpdir(), "m552-fixtures-pack-"));
const tarballs: Record<string, string> = {};
for (const name of ["tokens", "ui"]) {
  const printed = execFileSync("npm", ["pack", "--ignore-scripts", "--pack-destination", packDir], { cwd: join(ROOT, "packages", name), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  tarballs[name] = join(packDir, printed.trim().split("\n").filter((l) => l.endsWith(".tgz")).pop()!);
}

function consumerFor(source: string, theme: string, pages: number) {
  const consumer = mkdtempSync(join(tmpdir(), "m552-fixture-consumer-"));
  for (const name of ["tokens", "ui"]) {
    const target = join(consumer, "node_modules/@kinetixui", name);
    mkdirSync(target, { recursive: true });
    execFileSync("tar", ["-xzf", tarballs[name], "-C", target, "--strip-components=1"], { stdio: "pipe" });
    const deps = join(ROOT, "packages", name, "node_modules");
    if (existsSync(deps)) { try { symlinkSync(deps, join(target, "node_modules")); } catch { /* already linked */ } }
  }
  mkdirSync(join(consumer, "node_modules/@types"), { recursive: true });
  for (const name of ["react", "react-dom", "@types/react", "@types/react-dom"]) {
    try { symlinkSync(dirname(require.resolve(`${name}/package.json`)), join(consumer, "node_modules", name)); } catch { /* already linked */ }
  }
  writeFileSync(join(consumer, "design.tsx"), source);
  writeFileSync(join(consumer, "theme.css"), theme);
  writeFileSync(join(consumer, "package.json"), JSON.stringify({ name: "m552-fixture", private: true, version: "0.0.0", type: "module" }));
  writeFileSync(join(consumer, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, target: "ES2022", module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx", skipLibCheck: true, esModuleInterop: true, noEmit: true }, files: ["design.tsx"] }));
  const names = Array.from({ length: pages }, (_, i) => `Screen${i + 1}`);
  writeFileSync(join(consumer, "main.tsx"), `import React from "react";\nimport { createRoot } from "react-dom/client";\nimport { ${names.join(", ")} } from "./design";\nimport "@kinetixui/tokens/css";\nimport "@kinetixui/tokens/css/extras";\ncreateRoot(document.getElementById("root")!).render(<>${names.map((n) => `<${n} />`).join("")}</>);\n`);
  writeFileSync(join(consumer, "index.html"), '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Generated application</title><link rel="stylesheet" href="bundle.css"></head><body><main id="root" style="padding:24px"></main><script type="module" src="bundle.js"></script></body></html>');
  return consumer;
}

async function serve(directory: string) {
  const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
  let allowed: Map<string, AllowlistEntry> | null = null;
  const select = (key: string) => {
    if (allowed === null) allowed = buildAllowlist(directory);
    const hit = allowed.get(key);
    if (hit !== undefined) return hit;
    allowed = buildAllowlist(directory);
    return allowed.get(key);
  };
  const server = createServer((request, response) => {
    // The same allowlist as `consumer-harness.ts`, from the same function, so the two servers cannot
    // drift apart: a request selects an entry and never contributes to a path.
    const key = requestKey(request.url);
    const entry = key === null ? undefined : select(key);
    if (entry === undefined) { response.writeHead(404).end("not found"); return; }
    let body: Buffer;
    try { body = readFileSync(entry.file); } catch { response.writeHead(404).end("not found"); return; }
    response.writeHead(200, { "content-type": types[extname(entry.file)] ?? "application/octet-stream" }).end(body);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  return { origin: `http://127.0.0.1:${(server.address() as { port: number }).port}`, close: () => new Promise<void>((r) => server.close(() => r())) };
}

type Outcome = Record<string, unknown>;

describe("the five industry fixtures, end to end", () => {
  for (const fixture of FIXTURES) {
    it(`${fixture.id}: blueprint, audit, Figma, React export, build and browser`, async () => {
      const outcome: Outcome = { id: fixture.id, label: fixture.label, brief: fixture.description };

      // 1–4: the M5.51 chain, unchanged, on the standard catalogue-wide provider.
      const standard = buildBlueprint({ brief: fixture.description, provider: mockProvider() }).doc;
      expect(check(standard).ok).toBe(true);
      const requirements = classifyRequirements(fixture.requirements);
      const standardAudit = inspect(standard);
      const standardFigma = compile(standard, { adapter: inMemoryAdapter() });
      const standardExport = exportToReact(standard);
      outcome.catalogueRun = {
        domain: standard.domain,
        pages: standard.pages.length,
        nodes: Object.keys(provenanceOf(standard)).length,
        supportedRequirements: requirements.supported,
        unsupportedRequirements: requirements.unknown,
        unverifiedProRequirements: requirements.unverifiedPro,
        qualityFindings: standardAudit.findings.map((f: { code: string }) => f.code),
        qualityWorst: standardAudit.worst,
        figmaOps: standardFigma.count,
        reactExport: standardExport.status,
        reactExportReasons: standardExport.status === "refused" ? [...new Set(standardExport.diagnostics.map((d) => d.code))] : [],
        buildOutcome: standardExport.status === "exported" ? "attempted" : "not attempted — export refused",
        browserOutcome: standardExport.status === "exported" ? "attempted" : "not attempted — export refused",
      };
      // Every standard-provider fixture is block-heavy, so this is a refusal, and that is reported
      // as the fixture's outcome rather than quietly swapped for the exportable run below.
      expect(standardExport.status).toBe("refused");

      // 5–9: the same brief through the exportable provider, carried to a real browser.
      const doc = buildBlueprint({ brief: fixture.description, provider: exportableProvider() }).doc;
      expect(check(doc).ok).toBe(true);
      const audit = inspect(doc);
      const figma = compile(doc, { adapter: inMemoryAdapter() });
      const exported = exportToReact(doc);
      expect(exported.status).toBe("exported");
      if (exported.status !== "exported") return;

      const consumer = consumerFor(exported.output.source, exported.output.theme, doc.pages.length);
      let typecheckResult = "pass";
      let buildResult = "pass";
      let browserResult = "pass";
      let painted = "";
      try {
        try {
          execFileSync(process.execPath, [require.resolve("typescript/bin/tsc"), "--project", join(consumer, "tsconfig.json")], { stdio: "pipe" });
        } catch (error) { typecheckResult = `fail: ${String((error as { stdout?: string }).stdout ?? error).slice(0, 300)}`; }

        const viteRequire = createRequire(require.resolve("vite/package.json"));
        const esbuild = viteRequire("esbuild") as { build: (options: object) => Promise<unknown> };
        try {
          await esbuild.build({ entryPoints: [join(consumer, "main.tsx")], bundle: true, outfile: join(consumer, "bundle.js"), platform: "browser", format: "esm", jsx: "automatic", loader: { ".css": "css" }, define: { "process.env.NODE_ENV": '"production"' } });
        } catch (error) { buildResult = `fail: ${String(error).slice(0, 300)}`; }

        const { chromium } = await import("playwright");
        const site = await serve(consumer);
        const browser = await chromium.launch();
        try {
          const page = await browser.newPage();
          const failures: string[] = [];
          page.on("pageerror", (e) => failures.push(String(e)));
          page.on("console", (m) => { if (m.type() === "error") failures.push(m.text()); });
          await page.goto(`${site.origin}/index.html`);
          await page.waitForSelector("#root *", { timeout: 15_000 });
          painted = await page.locator("#root").innerText();
          await page.screenshot({ path: join(EVIDENCE, `${fixture.id}.png`), fullPage: true });
          if (failures.length) browserResult = `fail: ${failures.join(" | ").slice(0, 300)}`;
        } finally { await browser.close(); await site.close(); }
      } finally { rmSync(consumer, { recursive: true, force: true }); }

      outcome.exportableRun = {
        domain: doc.domain,
        pages: doc.pages.length,
        nodes: Object.keys(provenanceOf(doc)).length,
        components: [...new Set(topLevelRefs(doc))].sort(),
        qualityFindings: audit.findings.map((f: { code: string }) => f.code),
        qualityWorst: audit.worst,
        figmaOps: figma.count,
        reactExport: "exported",
        sourceBytes: exported.output.source.length,
        typecheck: typecheckResult,
        build: buildResult,
        browser: browserResult,
        paintedLines: painted.split("\n").filter(Boolean),
      };

      writeFileSync(join(EVIDENCE, `${fixture.id}.json`), JSON.stringify(outcome, null, 2));
      writeFileSync(join(EVIDENCE, `${fixture.id}.tsx`), exported.output.source);
      writeFileSync(join(EVIDENCE, `${fixture.id}.txt`), painted);

      expect(typecheckResult).toBe("pass");
      expect(buildResult).toBe("pass");
      expect(browserResult).toBe("pass");
      expect(painted.length).toBeGreaterThan(0);
    }, 300_000);
  }
});
