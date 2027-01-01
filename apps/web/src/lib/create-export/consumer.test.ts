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
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { buildBlueprint } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check } from "../../../../../scripts/create-engines/contracts.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { VISIBLE_PROPS } from "./capability";
import { exportToReact } from "./adapter";
import { exportableProvider } from "./provider";
import { bundle, installPacked, linkToolchain, packArtifacts, PACKAGES, serve, typecheck } from "./consumer-harness";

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

/**
 * The strings this document should paint, read from the capability contract's per-ref VISIBLE_PROPS.
 *
 * It used to be one flat list of property NAMES, which held "label" — visible text on an Input and an
 * `aria-label` on Progress and Switch. The first generated application containing a Progress therefore
 * failed with `"Completion" came from the blueprint but is not on the page`, blaming the exporter for
 * text it had correctly put in an attribute. The ref decides, so the ref is what we ask.
 */
export function visibleStrings(doc: Record<string, unknown>): string[] {
  const found = new Set<string>();
  const walk = (node: Record<string, unknown>) => {
    const ref = node.ref as string | undefined;
    for (const key of (ref ? VISIBLE_PROPS[ref] : undefined) ?? []) {
      const value = (node.props as Record<string, unknown> | undefined)?.[key];
      if (typeof value === "string" && value.trim()) found.add(value);
    }
    for (const child of (node.children as Record<string, unknown>[]) ?? []) walk(child);
  };
  for (const page of (doc.pages as { root?: Record<string, unknown> }[]) ?? []) if (page.root) walk(page.root);
  return [...found];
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
