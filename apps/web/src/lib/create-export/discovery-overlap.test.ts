// @vitest-environment node
/**
 * discovery-overlap.test.ts — how much the business-purpose discovery can actually steer generation.
 *
 * A5's stage 2 ran for all five fixtures and contributed nothing to any of them, which is the kind of
 * result that should be measured rather than mentioned. The numbers below are asserted so the claim
 * in the report is checkable and so an improvement in either dataset shows up as a failing test with
 * the new figure in it — the honest way for a measurement to go stale.
 */
import { describe, expect, it } from "vitest";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { DOMAINS, ROWS, ships, workflowParts, WORKFLOWS } from "../business-discovery";
import { catalogueSlug, exportCapability, refOfSlug } from "./capability";
import { contractProvider } from "./provider";
import manifest from "../../../../../components.manifest.json";

const EVIDENCE = process.env.M554_EVIDENCE ?? join(tmpdir(), "m554-discovery");
mkdirSync(EVIDENCE, { recursive: true });
const capability = exportCapability();
const exportableRefs = capability.components.map((c) => c.ref);
const composableBlocks = new Set(capability.blocks.filter((b) => b.status === "composable").map((b) => b.id));

describe("the overlap between business-purpose discovery and the exportable surface", () => {
  it("derives every exportable component's catalogue slug from a real manifest key", () => {
    // This is what makes the overlap below a measurement rather than a string coincidence: the ref
    // namespace and the slug namespace are joined by a convention, and a component that ever breaks
    // the convention fails here instead of silently dropping out of the overlap.
    const missing = exportableRefs.map(catalogueSlug).filter((slug) => !(slug in manifest.components));
    expect(missing).toEqual([]);
    expect(Object.keys(manifest.components).length).toBe(109);
  });

  it("is the four components added for it: the cited set and the exportable set now meet", () => {
    const cited = [...new Set(WORKFLOWS.flatMap((w) => workflowParts(w).components))].sort();
    // Slugs on both sides. The first version of this test compared cited SLUGS against exportable
    // PascalCase NAMES, so its `[]` was guaranteed by the comparison and not by the data. The
    // answer it gave was right for the sets of the time; it would have hidden any real overlap.
    const overlap = cited.filter((c) => refOfSlug(c) !== undefined);
    const report = {
      workflows: WORKFLOWS.length,
      domainsWithWorkflows: DOMAINS.filter((d) => WORKFLOWS.some((w) => w.domain === d.id)).map((d) => d.id),
      domainsWithoutWorkflows: DOMAINS.filter((d) => !WORKFLOWS.some((w) => w.domain === d.id)).map((d) => d.id),
      shippingRows: Object.values(ROWS).filter(ships).length,
      totalRows: Object.keys(ROWS).length,
      componentsCited: cited,
      exportableComponents: exportableRefs.map(catalogueSlug).sort(),
      exportableRefs: [...exportableRefs].sort(),
      componentOverlap: overlap,
      blocksCited: [...new Set(WORKFLOWS.flatMap((w) => workflowParts(w).blocks))].sort(),
      blockOverlap: [...new Set(WORKFLOWS.flatMap((w) => workflowParts(w).blocks))].filter((b) => composableBlocks.has(b)).sort(),
    };
    writeFileSync(join(EVIDENCE, "discovery-overlap.json"), `${JSON.stringify(report, null, 2)}\n`);

    // The measurement. Before A6 the overlap was genuinely empty — re-measured through the bridge
    // on the pre-A6 eleven, the eleven and the fourteen cited do not intersect — so discovery could
    // not choose between exportable parts at all. These four were selected FROM the cited list for
    // that reason, and they are the whole of the overlap today.
    expect(cited.length).toBe(14);
    expect(overlap).toEqual(["amount-display", "price-breakdown", "reference-code", "result-state"]);
    expect(overlap.map((s) => refOfSlug(s))).toEqual([
      "component:AmountDisplay", "component:PriceBreakdown", "component:ReferenceCode", "component:ResultState",
    ]);
  });

  it("names how few domains carry a workflow at all", () => {
    const withWorkflows = DOMAINS.filter((d) => WORKFLOWS.some((w) => w.domain === d.id));
    // Four of the five fixture domains resolve to a domain with no workflow, so stage 2 has nothing
    // to say about them beyond confirming the domain exists.
    expect(withWorkflows.length).toBeLessThan(DOMAINS.length);
    expect(DOMAINS.length).toBeGreaterThan(withWorkflows.length);
  });
});

describe("how strongly a discovery preference steers the plan", () => {
  it("raises a preferred component's share of planned sections, without excluding the rest", () => {
    // A number rather than a claim. `preferred` doubles an entry in the candidate pool, so its
    // expected share should rise by roughly its own weight and the unpreferred contract must still
    // appear — a hard filter would read as 100% here and would make a domain with thin workflow
    // citations generate a thinner application than the repository can build.
    const refs = ["component:AmountDisplay", "component:PriceBreakdown", "component:ReferenceCode", "component:ResultState"];
    const share = (preferred: readonly string[]) => {
      let hits = 0;
      let total = 0;
      for (let seed = 1; seed <= 200; seed += 1) {
        const plan = contractProvider({ seed, preferred }).propose({
          brief: "a commerce storefront with checkout",
          catalogue: { domains: DOMAINS.map((d) => d.id) },
        });
        for (const page of plan.pages) {
          for (const section of page.sections) {
            total += 1;
            if (refs.includes(section.ref)) hits += 1;
          }
        }
      }
      return { hits, total, share: hits / total };
    };
    const without = share([]);
    const withPreference = share(refs);
    writeFileSync(join(EVIDENCE, "preference-strength.json"), `${JSON.stringify({ without, withPreference }, null, 2)}\n`);

    expect(withPreference.share).toBeGreaterThan(without.share);
    // Still a preference: the four never take over the plan, and something outside them is planned.
    expect(withPreference.share).toBeLessThan(0.75);
    expect(withPreference.hits).toBeLessThan(withPreference.total);
  });
});
