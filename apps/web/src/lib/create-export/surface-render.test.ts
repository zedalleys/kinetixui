// @vitest-environment node
/**
 * surface-render.test.ts — every exportable component painted in a real browser, once.
 *
 * A2 asks that the inventory "distinguish declared support from actual generated, built and rendered
 * behavior". It does, and the first run of it reported the gap: 12 of the 15 declared components had
 * been painted by some fixture, and Badge, Input and Progress had not — declared, emitted, typed,
 * and never actually seen. A declared mapping nobody has rendered is an unverified claim, and the
 * five A5 fixtures cannot close that by design, because what they contain follows from their seeds.
 *
 * So this covers the surface deliberately: one document holding every exportable component, through
 * the same packed-consumer chain (install, the consumer's own typecheck, bundle, Chromium), with one
 * assertion per component. After this the inventory's two columns agree, and they agree because of
 * a run rather than because the gap was removed from the artifact.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { check } from "../../../../../scripts/create-engines/contracts.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { ADAPTERS } from "../create-studio/registry";
import { exportToReact } from "./adapter";
import { EXPORTABLE_REFS } from "./adapter";
import { VISIBLE_PROPS } from "./capability";
import { bundle, installPacked, linkToolchain, packArtifacts, serve, typecheck } from "./consumer-harness";

const COMPONENTS = EXPORTABLE_REFS.filter((r) => r.startsWith("component:"));
const EVIDENCE = process.env.M554_EVIDENCE_SURFACE ?? join(tmpdir(), "m554-surface");
mkdirSync(EVIDENCE, { recursive: true });

/** Unique text per property, so one component's paint cannot satisfy another's assertion. */
function distinctProps(ref: string, index: number): Record<string, unknown> {
  const props = { ...ADAPTERS[ref].defaults } as Record<string, unknown>;
  for (const key of VISIBLE_PROPS[ref] ?? []) {
    if (typeof props[key] === "string") props[key] = `S${index}-${key}`;
  }
  return props;
}

function documentOfSurface() {
  let n = 1;
  const children = COMPONENTS.map((ref, i) => ({ id: `node_${++n}`, kind: "component", ref, props: distinctProps(ref, i + 1) }));
  const root = { id: "node_1", kind: "slot", name: "page", children };
  const provenance: Record<string, unknown> = {};
  for (const node of [root, ...children]) {
    provenance[node.id] = { by: "ai", model: "surface/1", requestId: "req_surface", at: "2026-12-03T00:00:00Z" };
  }
  return {
    schemaVersion: 1, id: "proj_surfacerender", name: "Surface render", domain: "domain:saas-admin",
    designSystem: { preset: "KX1_eyJ2IjoxfQ" },
    pages: [{ id: "page_home", name: "Home", route: "/", root }],
    nextNodeId: n + 1, provenance,
  };
}

let tarballs: Record<string, string>;
const workDir = mkdtempSync(join(tmpdir(), "kinetix-surface-"));
beforeAll(() => { tarballs = packArtifacts(workDir); }, 180_000);

describe("every exportable component, painted", () => {
  it("validates, audits, typechecks, bundles and paints all fifteen", async () => {
    const doc = documentOfSurface();
    const verdict = check(doc);
    expect(verdict.ok, `canonical validation: ${JSON.stringify(verdict.errors ?? [])}`).toBe(true);
    const findings = inspect(doc).findings as { severity: string }[];
    expect(findings.filter((f) => f.severity === "blocking")).toEqual([]);

    const outcome = exportToReact(doc);
    if (outcome.status !== "exported") throw new Error(`export refused: ${outcome.diagnostics.map((d) => d.code).join(", ")}`);

    const consumer = mkdtempSync(join(tmpdir(), "kinetix-surface-consumer-"));
    try {
      installPacked(consumer, tarballs);
      linkToolchain(consumer);
      writeFileSync(join(consumer, "design.tsx"), outcome.output.source);
      writeFileSync(join(consumer, "theme.css"), outcome.output.theme);
      writeFileSync(join(consumer, "package.json"), JSON.stringify({ name: "kinetix-surface-consumer", private: true, version: "0.0.0", type: "module" }));
      writeFileSync(join(consumer, "tsconfig.json"), JSON.stringify({
        compilerOptions: { strict: true, target: "ES2022", module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx", skipLibCheck: true, esModuleInterop: true, noEmit: true },
        files: ["design.tsx"],
      }));
      typecheck(consumer);
      await bundle(consumer, 1);

      const { chromium } = await import("playwright");
      const site = await serve(consumer);
      const browser = await chromium.launch();
      try {
        const page = await browser.newPage();
        const failures: string[] = [];
        page.on("pageerror", (error) => failures.push(String(error)));
        page.on("console", (message) => { if (message.type() === "error") failures.push(message.text()); });
        await page.goto(`${site.origin}/index.html`);
        await page.waitForSelector("#root *", { timeout: 15_000 });
        const text = await page.locator("#root").innerText();
        const html = await page.locator("#root").innerHTML();
        await page.screenshot({ path: join(EVIDENCE, "surface-rendered.png"), fullPage: true });
        writeFileSync(join(EVIDENCE, "surface-rendered.txt"), text);

        const children = (doc.pages as { root: { children: { ref: string; props: Record<string, unknown> }[] } }[])[0].root.children;
        const painted: Record<string, string> = {};
        for (const node of children) {
          const strings = (VISIBLE_PROPS[node.ref] ?? [])
            .map((key) => node.props[key])
            .filter((v): v is string => typeof v === "string" && v.trim().length > 0);
          if (strings.length > 0) {
            for (const expected of strings) {
              expect(text, `${node.ref} did not paint ${JSON.stringify(expected)}`).toContain(expected);
            }
            painted[node.ref] = "visible text";
            continue;
          }
          // Progress and Switch put their only text in an accessible name, so the proof that they
          // rendered is the attribute in the DOM — asserting painted text would assert a bug.
          const name = node.props.label;
          expect(typeof name, `${node.ref} has no visible text and no label to verify`).toBe("string");
          expect(html, `${node.ref} is not in the DOM with its accessible name`).toContain(String(name));
          painted[node.ref] = "accessible name";
        }
        expect(Object.keys(painted).sort()).toEqual([...COMPONENTS].sort());
        expect(failures, `console or page errors: ${failures.join(" | ")}`).toEqual([]);
        writeFileSync(join(EVIDENCE, "surface-render.json"), `${JSON.stringify({ refs: COMPONENTS, painted }, null, 2)}\n`);
      } finally { await browser.close(); await site.close(); }
    } finally { rmSync(consumer, { recursive: true, force: true }); }
  }, 420_000);
});
