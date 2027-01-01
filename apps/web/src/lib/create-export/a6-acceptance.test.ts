// @vitest-environment node
/**
 * a6-acceptance.test.ts — the four component mappings added under M5.54 A6, each built and rendered.
 *
 * A6 requires that "every added mapping must pass actual generated-consumer acceptance". The five A5
 * fixtures cannot supply that. They plan from a seeded provider, so which refs a fixture contains is
 * a property of the seed: re-running them after A6 put AmountDisplay and ResultState into the
 * agriculture application and PriceBreakdown into the enterprise one, left ReferenceCode out
 * altogether, and — the point — gave the commerce fixture, the ONE domain whose discovery cites all
 * four, a plan containing none of them. Acceptance that depends on a seed is not acceptance.
 *
 * So the document here names the four deliberately, and takes them through the same chain the
 * fixtures use and in the same way a stranger would receive it: canonical validation, blocking
 * audit, export, `npm pack`ed artifacts installed into a scratch consumer, the consumer's own
 * typecheck, a bundle, and a Chromium render whose painted text is compared against the properties
 * the document set. Each assertion names one component, so a failure says which mapping broke.
 *
 * The negative control is the fifth test: the same document with one new component's emitter output
 * replaced by a component that does not exist must fail the typecheck. Without it a green run here
 * would only show that the chain runs, not that it would notice.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { check } from "../../../../../scripts/create-engines/contracts.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { ADAPTERS } from "../create-studio/registry";
import { exportToReact } from "./adapter";
import { EMITTED_REFS } from "./emitters";
import { REQUIRED_PROPS, VISIBLE_PROPS } from "./capability";
import { bundle, installPacked, linkToolchain, packArtifacts, serve, typecheck } from "./consumer-harness";

/** The four mappings A6 added, in the order discovery cites them. */
const ADDED = [
  "component:AmountDisplay",
  "component:PriceBreakdown",
  "component:ReferenceCode",
  "component:ResultState",
] as const;

/**
 * Text chosen per property so that each string is unique across the whole document. A shared value
 * like "Total" would let one component's paint satisfy another's assertion.
 */
function distinctProps(ref: string, index: number): Record<string, unknown> {
  const props = { ...ADAPTERS[ref].defaults } as Record<string, unknown>;
  for (const key of VISIBLE_PROPS[ref] ?? []) {
    if (typeof props[key] === "string") props[key] = `A6-${index}-${key}`;
  }
  return props;
}

function documentOfAdded() {
  let n = 1;
  const children = ADDED.map((ref, i) => ({ id: `node_${++n}`, kind: "component", ref, props: distinctProps(ref, i + 1) }));
  const root = { id: "node_1", kind: "slot", name: "page", children };
  const provenance: Record<string, unknown> = {};
  for (const node of [root, ...children]) {
    provenance[node.id] = { by: "ai", model: "a6/1", requestId: "req_a6", at: "2026-12-03T00:00:00Z" };
  }
  return {
    schemaVersion: 1, id: "proj_a6acceptance", name: "A6 acceptance", domain: "domain:commerce",
    designSystem: { preset: "KX1_eyJ2IjoxfQ" },
    pages: [{ id: "page_home", name: "Home", route: "/", root }],
    nextNodeId: n + 1, provenance,
  };
}

function buildConsumer(tarballs: Record<string, string>, mutate?: (source: string) => string) {
  const doc = documentOfAdded();
  const verdict = check(doc);
  expect(verdict.ok, `canonical validation must pass before export: ${JSON.stringify(verdict.errors ?? [])}`).toBe(true);
  const audit = inspect(doc).findings as { severity: string }[];
  expect(audit.filter((f) => f.severity === "blocking")).toEqual([]);

  const outcome = exportToReact(doc);
  if (outcome.status !== "exported") throw new Error(`export refused: ${outcome.diagnostics.map((d) => d.code).join(", ")}`);

  const consumer = mkdtempSync(join(tmpdir(), "kinetix-a6-consumer-"));
  installPacked(consumer, tarballs);
  linkToolchain(consumer);
  const source = mutate ? mutate(outcome.output.source) : outcome.output.source;
  writeFileSync(join(consumer, "design.tsx"), source);
  writeFileSync(join(consumer, "theme.css"), outcome.output.theme);
  writeFileSync(join(consumer, "package.json"), JSON.stringify({ name: "kinetix-a6-consumer", private: true, version: "0.0.0", type: "module" }));
  writeFileSync(join(consumer, "tsconfig.json"), JSON.stringify({
    compilerOptions: { strict: true, target: "ES2022", module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx", skipLibCheck: true, esModuleInterop: true, noEmit: true },
    files: ["design.tsx"],
  }));
  return { consumer, source, doc };
}

let tarballs: Record<string, string>;
const workDir = mkdtempSync(join(tmpdir(), "kinetix-a6-"));
/** Where the render evidence lands, so a reviewer can look at what the four actually painted. */
const EVIDENCE = process.env.M554_EVIDENCE_A6 ?? workDir;
mkdirSync(EVIDENCE, { recursive: true });
beforeAll(() => { tarballs = packArtifacts(workDir); }, 180_000);

describe("A6: the four added component mappings, as a consumer receives them", () => {
  it("has an emitter for each of the four, and each is in the contract's required and visible tables", () => {
    for (const ref of ADDED) {
      expect(EMITTED_REFS, `${ref} has no emitter`).toContain(ref);
      expect(REQUIRED_PROPS, `${ref} is not in REQUIRED_PROPS`).toHaveProperty(ref);
      expect(VISIBLE_PROPS, `${ref} is not in VISIBLE_PROPS`).toHaveProperty(ref);
    }
  });

  it("exports one source importing all four by name from the published entry point", () => {
    const { consumer, source } = buildConsumer(tarballs);
    try {
      expect(source).toContain('from "@kinetixui/ui"');
      expect(source).not.toContain("@/");
      for (const ref of ADDED) {
        const name = ref.slice("component:".length);
        expect(source, `${name} is not in the generated source`).toContain(`<${name}`);
      }
    } finally { rmSync(consumer, { recursive: true, force: true }); }
  }, 180_000);

  it("typechecks against the packed artifacts, so each mapping's props match the published types", () => {
    const { consumer } = buildConsumer(tarballs);
    try { expect(() => typecheck(consumer)).not.toThrow(); }
    finally { rmSync(consumer, { recursive: true, force: true }); }
  }, 180_000);

  it("bundles and paints all four in Chromium, each with the text the document gave it", async () => {
    const { consumer, doc } = buildConsumer(tarballs);
    try {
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
        await page.screenshot({ path: join(EVIDENCE, "a6-rendered.png"), fullPage: true });
        writeFileSync(join(EVIDENCE, "a6-rendered.txt"), text);

        // One assertion per component, naming it, so a regression says which mapping stopped
        // painting rather than that the page changed.
        const children = (doc.pages as { root: { children: { ref: string; props: Record<string, unknown> }[] } }[])[0].root.children;
        for (const node of children) {
          const expectedStrings = (VISIBLE_PROPS[node.ref] ?? [])
            .map((key) => node.props[key])
            .filter((value): value is string => typeof value === "string" && value.trim().length > 0);
          expect(expectedStrings.length, `${node.ref} declares no visible text, so this arm proves nothing about it`).toBeGreaterThan(0);
          for (const expected of expectedStrings) {
            expect(text, `${node.ref} did not paint ${JSON.stringify(expected)}`).toContain(expected);
          }
        }
        expect(failures, `console or page errors: ${failures.join(" | ")}`).toEqual([]);
        const evidence = { refs: children.map((c) => c.ref), painted: text, screenshot: "a6-rendered.png" };
        writeFileSync(join(EVIDENCE, "a6-acceptance.json"), `${JSON.stringify(evidence, null, 2)}\n`);
      } finally { await browser.close(); await site.close(); }
    } finally { rmSync(consumer, { recursive: true, force: true }); }
  }, 300_000);

  it("fails the typecheck when one added component is renamed to something unpublished", () => {
    // The control. If this passes, the three arms above are not checking anything about these four.
    const { consumer } = buildConsumer(tarballs, (source) =>
      source.replace(/\bPriceBreakdown\b/g, "PriceBreakdownThatDoesNotExist"),
    );
    try {
      expect(() => typecheck(consumer)).toThrow();
      let message = "";
      try { typecheck(consumer); } catch (error) { message = String((error as { stdout?: string }).stdout ?? error); }
      expect(message).toMatch(/PriceBreakdownThatDoesNotExist/);
    } finally { rmSync(consumer, { recursive: true, force: true }); }
  }, 180_000);

  it("packed both libraries, so the arms above compiled against publishable artifacts", () => {
    for (const name of Object.keys(tarballs)) expect(readFileSync(tarballs[name]).byteLength).toBeGreaterThan(1000);
  });
});
