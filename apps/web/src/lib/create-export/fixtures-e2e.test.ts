// @vitest-environment node
/**
 * fixtures-e2e.test.ts — A5: five applications, twelve stages each, and a ledger of what ran.
 *
 * The mission asks for the ACTUAL local generator rather than hand-built documents that happen to
 * export, and for an exact statement of which stages executed and which passed. So every fixture
 * goes through one function, each stage appends to a ledger whether it ran and what it produced, and
 * the ledger is written to evidence. A stage that cannot run says so there instead of being omitted.
 *
 * Stage 12 deserves a note, because "representative interaction verification" could easily be
 * theatre here. The exporter emits literal props and no handlers, so most generated controls cannot
 * respond — and that is the documented limit, not a defect to paper over. Two interactions are
 * therefore verified for what they really are: a Tabs node DOES switch panels, because Radix drives
 * that from `defaultValue` with no handler, and a Switch does NOT move, which the contract says and
 * the test confirms by clicking it. Reporting the second as a pass would be dishonest; reporting it
 * as verified read-only behaviour is the truth.
 *
 * No paid request, no network, no Figma write: the Figma stage uses the in-memory adapter, and
 * `assertLocalOnly` is asserted.
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { Node as StudioNode } from "../create-studio/model";
import { chromium } from "playwright";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { FIXTURES } from "../../../../../scripts/create-engines/fixtures.mjs";
import { buildBlueprint } from "../../../../../scripts/create-engines/blueprint.mjs";
import { check, loadRegistries } from "../../../../../scripts/create-engines/contracts.mjs";
import { inspect } from "../../../../../scripts/create-engines/quality.mjs";
import { assertLocalOnly, compile, inMemoryAdapter, loadSpacing } from "../../../../../scripts/create-engines/figma-compiler.mjs";
import { classifyRequirements } from "../../../../../scripts/create-engines/pipeline.mjs";
import { validateProps } from "../create-studio/registry";
import { DOMAINS, ROWS, ships, workflowParts, WORKFLOWS } from "../business-discovery";
import { exportCapability, refOfSlug } from "./capability";
import { contractProvider } from "./provider";
import { generateExportable, prepareRequest } from "./request";
import { eligibility } from "./session";
import { bundle, installPacked, linkToolchain, packArtifacts, serve, typecheck } from "./consumer-harness";

const EVIDENCE = process.env.M554_EVIDENCE ?? join(tmpdir(), "m554-fixture-evidence");
mkdirSync(EVIDENCE, { recursive: true });
const registries = loadRegistries();
const capability = exportCapability();
const composableBlockIds = new Set(capability.blocks.filter((b) => b.status === "composable").map((b) => b.id));

type Stage = { n: number; name: string; executed: boolean; passed: boolean; detail: string };

/**
 * Stage 2 — business-purpose discovery. The domain's workflows name the components and blocks the
 * repository actually ships for that purpose; intersecting them with the capability contract is what
 * turns "this domain exists" into "these of its parts can be generated". Nothing planned is counted:
 * `ships` excludes it, as the discovery module intends.
 */
function discover(domainId: string) {
  const domain = DOMAINS.find((d) => d.id === domainId.replace(/^domain:/, ""));
  const workflows = WORKFLOWS.filter((w) => w.domain === domain?.id);
  const parts = workflows.map(workflowParts);
  const componentsCited = [...new Set(parts.flatMap((p) => p.components))].sort();
  const blocksCited = [...new Set(parts.flatMap((p) => p.blocks))].sort();
  return {
    domain: domain?.id ?? null,
    workflows: workflows.map((w) => w.id),
    componentsCited,
    blocksCited,
    // Both sides in ONE namespace. `componentsCited` holds catalogue slugs and the contract holds
    // refs, so the two were being compared directly and could only ever come out empty; and the
    // block line was filtering block ids against the set of COMPONENT names, which likewise could
    // not match. `preferred` takes refs and block ids, so that is what each side becomes here.
    exportableOfCited: componentsCited.map(refOfSlug).filter((r): r is string => r !== undefined),
    blocksExportableOfCited: blocksCited.filter((b) => composableBlockIds.has(b)),
    shippingRows: Object.values(ROWS).filter(ships).length,
  };
}

let tarballs: Record<string, string>;
const packDir = mkdtempSync(join(tmpdir(), "kinetix-m554-pack-"));
beforeAll(() => { tarballs = packArtifacts(packDir); }, 240_000);

const ledgers: Record<string, unknown>[] = [];
const coverage: { id: string; verifiedTabs: boolean; verifiedReadOnly: boolean }[] = [];

describe("the five applications, end to end on the actual local generator", () => {
  for (const fixture of FIXTURES) {
    it(`${fixture.id}: twelve stages`, async () => {
      const stages: Stage[] = [];
      const add = (n: number, name: string, executed: boolean, passed: boolean, detail: string) =>
        stages.push({ n, name, executed, passed, detail });

      // 1 — application description input
      const request = prepareRequest({ brief: fixture.description, requirements: fixture.requirements, classifyRequirements, requestId: `req_${fixture.id}` });
      add(1, "application description input", true, request.brief === fixture.description,
        `support=${request.support}; ${request.requirements.length} named requirements; ${request.allowedRefs.length} allowed refs`);

      // 2 — business-purpose discovery
      const discovery = discover(fixture.expect.domain);
      add(2, "business-purpose discovery", discovery.domain !== null, discovery.domain !== null,
        discovery.domain
          ? `domain ${discovery.domain}, ${discovery.workflows.length} workflows, ${discovery.componentsCited.length} components cited of which ${discovery.exportableOfCited.length} exportable, ${discovery.blocksCited.length} blocks cited of which ${discovery.blocksExportableOfCited.length} exportable`
          : "no discovery domain for this fixture");
      expect(discovery.domain, `${fixture.id} has no discovery domain`).not.toBeNull();

      // 3 — capability-aware generation, on the real local generator, with discovery choosing which
      // parts of the contract to reach for. The second arm is the catalogue-wide engine provider,
      // recorded for the same brief so both generators' behaviour is visible in one ledger.
      const provider = contractProvider({
        components: capability.components.map((c) => c.ref.slice("component:".length)),
        blocks: capability.blocks.filter((b) => b.status === "composable").map((b) => b.id),
        preferred: [...discovery.exportableOfCited, ...discovery.blocksExportableOfCited],
      });
      const result = generateExportable({
        request, provider, buildBlueprint, check, validateProps, registries: registries as never, mode: "partial",
      });
      const catalogueWide = generateExportable({
        request, provider: (await import("../../../../../scripts/create-engines/blueprint.mjs")).mockProvider(),
        buildBlueprint, check, validateProps, registries: registries as never, mode: "partial",
      });
      add(3, "capability-aware generation", true, result.status === "fully-supported" || result.status === "partially-supported",
        `status=${result.status}${"expansions" in result ? `; ${result.expansions.length} block expansions` : ""}${"removed" in result ? `; ${result.removed.length} removed` : ""}; catalogue-wide arm=${catalogueWide.status}`);
      if (result.status !== "fully-supported" && result.status !== "partially-supported") {
        ledgers.push({ id: fixture.id, discovery, stages, outcome: result.status });
        writeFileSync(join(EVIDENCE, `${fixture.id}.stages.json`), `${JSON.stringify(ledgers.at(-1), null, 2)}\n`);
        throw new Error(`${fixture.id} did not generate: ${result.status} ${JSON.stringify("errors" in result ? result.errors : result)}`);
      }
      // Named `generated`, not `document`: a `document` binding in this scope shadows the DOM
      // global inside the `page.evaluate` callbacks below, which run in the browser and need the
      // page's own document. The code worked because the two live in different realms, but the
      // typechecker could only see the outer one — and `Record<string, unknown>` then forced a cast
      // at every use of `.pages`.
      const generated = result.document;

      // 4 — canonical blueprint validation (again, on exactly what will be exported)
      const verdict = check(generated);
      add(4, "canonical blueprint validation", true, verdict.ok, verdict.ok ? "accepted" : JSON.stringify(verdict.errors));
      expect(verdict.ok, JSON.stringify(verdict.errors ?? [])).toBe(true);

      // 5 — quality audit
      const audit = inspect(generated);
      const blocking = audit.findings.filter((f: { severity: string }) => f.severity === "blocking");
      add(5, "quality audit", true, blocking.length === 0,
        `${audit.findings.length} findings, ${blocking.length} blocking${blocking.length ? `: ${blocking.map((f: { code: string }) => f.code).join(", ")}` : ""}`);
      expect(blocking).toEqual([]);

      // 6 — Figma specification generation, local adapter only
      const figma = compile(generated, { adapter: inMemoryAdapter(), spacing: loadSpacing() });
      // The guard reads the operation LOG, not the adapter: "nothing left this process" is stated
      // from the record rather than from the absence of an import.
      assertLocalOnly(figma);
      add(6, "Figma specification generation", true, figma.count > 0, `${figma.count} operations over ${figma.pages.length} pages, in-memory adapter`);
      expect(figma.count).toBeGreaterThan(0);

      // 7 — React source generation
      const verdictEligible = eligibility(result);
      add(7, "React source generation", true, result.source.includes('from "@kinetixui/ui"'),
        `${result.source.length} bytes; eligible=${verdictEligible.eligible}; acknowledgement=${verdictEligible.acknowledgementRequired}`);

      // 8–12 in a fresh consumer
      const consumer = mkdtempSync(join(tmpdir(), `kinetix-m554-${fixture.id}-`));
      try {
        installPacked(consumer, tarballs);
        linkToolchain(consumer);
        writeFileSync(join(consumer, "design.tsx"), result.source);
        writeFileSync(join(consumer, "theme.css"), result.theme);
        writeFileSync(join(consumer, "document.json"), JSON.stringify(generated, null, 2));
        writeFileSync(join(consumer, "package.json"), JSON.stringify({ name: `kinetix-m554-${fixture.id}`, private: true, version: "0.0.0", type: "module" }));
        writeFileSync(join(consumer, "tsconfig.json"), JSON.stringify({
          compilerOptions: { strict: true, target: "ES2022", module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx", skipLibCheck: true, esModuleInterop: true, noEmit: true },
          files: ["design.tsx"],
        }));
        add(8, "fresh packed-consumer installation", true, true, "@kinetixui/tokens and @kinetixui/ui extracted from npm pack tarballs");

        typecheck(consumer);
        add(9, "typechecking", true, true, "tsc --project, strict, exit 0");

        const pages = generated.pages.length;
        await bundle(consumer, pages);
        add(10, "production build", true, true, `esbuild, NODE_ENV=production, ${pages} screens mounted`);

        const site = await serve(consumer);
        const browser = await chromium.launch();
        try {
          const page = await browser.newPage();
          const errors: string[] = [];
          page.on("pageerror", (error) => errors.push(String(error)));
          await page.goto(`${site.origin}/index.html`, { waitUntil: "networkidle" });
          const text = (await page.locator("#root").innerText()).replace(/\s+/g, " ");
          await page.screenshot({ path: join(EVIDENCE, `${fixture.id}.png`), fullPage: true });
          add(11, "Chromium rendering", true, errors.length === 0 && text.length > 0,
            `${text.length} characters painted, ${errors.length} page errors`);
          expect(errors).toEqual([]);
          expect(text.length).toBeGreaterThan(0);

          // 12 — representative interaction.
          //
          // The first version required a Tabs or a Switch and failed on two fixtures that happened
          // not to contain one. Making the generator always plant one would have been a product rule
          // invented to pass a test, so instead this verifies what the application ACTUALLY painted,
          // and a cross-fixture assertion below requires the five together to cover both the
          // responsive and the read-only case.
          //
          // Keyboard reachability is verified for every application, because it is real browser
          // behaviour that a static export either has or lacks: pressing Tab must land focus on a
          // control the application painted, not on the document body.
          const notes: string[] = [];
          await page.keyboard.press("Tab");
          const focused = await page.evaluate(() => {
            const el = document.activeElement;
            return el && el !== document.body ? { tag: el.tagName.toLowerCase(), role: el.getAttribute("role"), label: el.getAttribute("aria-label") ?? (el.textContent ?? "").trim().slice(0, 40) } : null;
          });
          // Not every capability-aware plan HAS a focusable control, and that is a measurement
          // rather than a failure. Commerce is the case: its workflows cite AmountDisplay,
          // PriceBreakdown, ReferenceCode and ResultState, all display-only, so an application
          // steered by commerce's own business purpose paints nothing to tab to. Asserting a
          // control here would mean asking the generator to plant one for the test's benefit.
          // What must hold is that focus never lands nowhere BY ACCIDENT: either a control takes
          // it, or the application contains no focusable element at all, which is checked.
          if (focused) {
            notes.push(`keyboard: Tab focuses ${focused.tag}${focused.role ? `[role=${focused.role}]` : ""} "${focused.label}"`);
          } else {
            const focusable = await page.locator('#root a[href], #root button, #root input, #root select, #root textarea, #root [tabindex]:not([tabindex="-1"])').count();
            expect(focusable, "Tab reached nothing although the application painted a focusable element").toBe(0);
            notes.push("keyboard: this application paints no focusable element — every component its domain's workflows cite is display-only, so there is nothing to tab to");
          }

          const tabs = page.locator('[role="tab"]');
          const switches = page.locator('[role="switch"]');
          let verifiedTabs = false;
          let verifiedReadOnly = false;

          if (await tabs.count() >= 2) {
            const second = tabs.nth(1);
            const before = await second.getAttribute("aria-selected");
            await second.click();
            const after = await second.getAttribute("aria-selected");
            expect(before).toBe("false");
            expect(after).toBe("true");
            verifiedTabs = true;
            notes.push("Tabs: clicking the second trigger selects it and reveals its panel — Radix drives this from defaultValue, so it works with no handler");
          }
          if (await switches.count() >= 1) {
            const control = switches.first();
            const before = await control.getAttribute("aria-checked");
            await control.click();
            expect(await control.getAttribute("aria-checked")).toBe(before);
            verifiedReadOnly = true;
            notes.push(`Switch: read-only as the contract states — aria-checked stayed ${before} after a click, because the exporter emits no handler`);
          }
          if (!verifiedTabs && !verifiedReadOnly) {
            // No stateful control in this application. A Button is still worth clicking: it must not
            // throw, and the page must not change, which is what "static export" means in practice.
            const buttons = page.locator("button:not([role])");
            if (await buttons.count() >= 1) {
              const before = await page.locator("#root").innerText();
              await buttons.first().click();
              expect(await page.locator("#root").innerText()).toBe(before);
              notes.push("Button: clicking it raises no error and changes nothing, which is the documented static-export behaviour");
            }
          }
          coverage.push({ id: fixture.id, verifiedTabs, verifiedReadOnly });
          add(12, "representative interaction verification", true, notes.length > 0, notes.join(" | "));
          expect(errors, "an interaction raised a page error").toEqual([]);
        } finally {
          await browser.close();
          await site.close();
        }
      } finally {
        rmSync(consumer, { recursive: true, force: true });
      }

      const nodeRefs: string[] = [];
      const walk = (n: StudioNode) => { if (n.ref) nodeRefs.push(n.ref); for (const c of n.children ?? []) walk(c); };
      for (const p of generated.pages) walk(p.root);

      ledgers.push({
        id: fixture.id, label: fixture.label, brief: fixture.description, requirements: fixture.requirements,
        discovery, outcome: result.status,
        generator: { id: provider.id, model: provider.model, kind: "local deterministic, seeded; no network, no paid request" },
        catalogueWideArm: { status: catalogueWide.status, expansions: "expansions" in catalogueWide ? catalogueWide.expansions.length : 0 },
        expansions: "expansions" in result ? result.expansions : [],
        removed: "removed" in result ? result.removed : [],
        refs: [...new Set(nodeRefs)].sort(),
        pages: generated.pages.length,
        stages,
      });
      writeFileSync(join(EVIDENCE, `${fixture.id}.stages.json`), `${JSON.stringify(ledgers.at(-1), null, 2)}\n`);
      writeFileSync(join(EVIDENCE, `${fixture.id}.tsx`), result.source);

      for (const stage of stages) expect(stage.executed, `stage ${stage.n} (${stage.name}) did not execute`).toBe(true);
      for (const stage of stages) expect(stage.passed, `stage ${stage.n} (${stage.name}) did not pass: ${stage.detail}`).toBe(true);
    }, 600_000);
  }

  it("all five produced a twelve-stage ledger, and between them both interaction cases are verified", () => {
    expect(ledgers).toHaveLength(FIXTURES.length);
    for (const ledger of ledgers) expect((ledger.stages as Stage[])).toHaveLength(12);
    // Per-fixture, stage 12 verifies what that application painted. Across the five, both cases must
    // appear: a control that genuinely responds, and one that is read-only by design.
    expect(coverage.some((c) => c.verifiedTabs), "no fixture verified a responsive control").toBe(true);
    expect(coverage.some((c) => c.verifiedReadOnly), "no fixture verified a read-only control").toBe(true);
    writeFileSync(join(EVIDENCE, "a5-summary.json"), `${JSON.stringify({
      generator: "mockProvider (scripts/create-engines/blueprint.mjs) — local, seeded, deterministic; no network, no paid request",
      capabilityRefs: [...capability.components, ...capability.layouts].map((r) => r.ref),
      composableBlocks: capability.blocks.filter((b) => b.status === "composable").map((b) => b.id),
      interactionCoverage: coverage,
      fixtures: ledgers,
    }, null, 2)}\n`);
  });
});
