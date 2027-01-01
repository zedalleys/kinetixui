/**
 * quality.mjs — the design-system quality engine for Create documents.
 *
 * It reports what the canonical validator has no opinion about, and never contradicts it. The
 * validator answers "could this be stored?"; this answers "is it good work?". So the order matters:
 * an invalid document gets one finding pointing at the validator, and no style findings at all,
 * because advice about captions over a document that cannot be stored is noise.
 *
 * Every rule here mirrors one the repository already enforces somewhere — the accessible-name rules
 * are `create-studio/registry.ts` `validateProps`'s own three, the spacing rule is the token scale
 * in `tokens/primitives/dimension.json`. A rule invented here would be a second standard.
 *
 * There is no score. A number over a set of findings would let a clean page offset a broken one, and
 * the project's own rule for aggregates is the floor, never an average: `worst()` returns the
 * strongest severity present and nothing else.
 */
import { check, loadRegistries, restrictedCapabilities, restrictionFacts } from "./contracts.mjs";
import { loadSpacing } from "./figma-compiler.mjs";

/** Stable codes. A surface may group by these; it may not invent one. */
export const CODES = [
  "not-valid",
  "empty-page",
  "raw-dimension",
  "missing-accessible-name",
  "duplicate-sibling-caption",
  "provenance-gap",
];

export const SEVERITY = { blocking: 2, advisory: 1 };
const ORDER = ["blocking", "advisory"];

/** The floor, not an average: the strongest severity present, or null for a clean document. */
export const worst = (findings) => ORDER.find((s) => findings.some((f) => f.severity === s)) ?? null;

/** Props that name a distance and must therefore name a token. From the Studio's own controls. */
const DIMENSION_PROPS = new Set(["gap", "padding", "margin", "spacing", "inset"]);

/**
 * The accessible-name rules, mirroring `validateProps` in apps/web/src/lib/create-studio/registry.ts.
 *
 * This table was incomplete, and the gap mattered: it covered Input and Tabs only, so after M5.53
 * added six components it reported NO blocking finding on a document whose Alert had no title or
 * whose Switch had no accessible name — both of which `validateProps` rejects at export. A
 * blocking-severity audit that silently stops covering new components is worse than no audit, because
 * a green result is taken as a result.
 *
 * It stays a second copy because this is a `.mjs` module and `registry.ts` imports JSON without
 * import attributes, so plain Node cannot load it. What changed is that the copy can no longer
 * diverge unnoticed: `apps/web/src/lib/create-export/contract.test.ts` derives the expected table
 * from the capability contract and asserts this one equals it.
 */
const NAME_RULES = {
  Alert: [["title", "an Alert node needs title so a screen reader can announce it"]],
  AmountDisplay: [["value", "an AmountDisplay node needs value so a screen reader can announce it"]],
  Avatar: [["fallback", "an Avatar node needs fallback so a screen reader can announce it"]],
  DescriptionList: [
    ["firstTerm", "a DescriptionList node needs firstTerm so a screen reader can announce it"],
    ["firstDetail", "a DescriptionList node needs firstDetail so a screen reader can announce it"],
  ],
  Input: [["label", "an Input node needs label so a screen reader can announce it"]],
  Metric: [
    ["label", "a Metric node needs label so a screen reader can announce it"],
    ["value", "a Metric node needs value so a screen reader can announce it"],
  ],
  PriceBreakdown: [
    ["firstLabel", "a PriceBreakdown node needs firstLabel so a screen reader can announce it"],
    ["firstValue", "a PriceBreakdown node needs firstValue so a screen reader can announce it"],
    ["totalLabel", "a PriceBreakdown node needs totalLabel so a screen reader can announce it"],
    ["totalValue", "a PriceBreakdown node needs totalValue so a screen reader can announce it"],
  ],
  Progress: [["label", "a Progress node needs label so a screen reader can announce it"]],
  ReferenceCode: [
    ["label", "a ReferenceCode node needs label so a screen reader can announce it"],
    ["value", "a ReferenceCode node needs value so a screen reader can announce it"],
  ],
  ResultState: [["title", "a ResultState node needs title so a screen reader can announce it"]],
  Switch: [["label", "a Switch node needs label so a screen reader can announce it"]],
  Tabs: [
    ["firstLabel", "a Tabs node needs firstLabel so a screen reader can announce it"],
    ["secondLabel", "a Tabs node needs secondLabel so a screen reader can announce it"],
  ],
};
export { NAME_RULES };

const nodesOf = (doc) => {
  const out = [];
  const walk = (node, page, path) => {
    out.push({ node, page, path });
    (node.children ?? []).forEach((child, i) => walk(child, page, `${path}.children[${i}]`));
  };
  (doc.pages ?? []).forEach((page, i) => walk(page.root, page, `pages[${i}].root`));
  return out;
};

/**
 * @returns {{ findings: object[], worst: string|null, restriction: object }}
 */
export function inspect(doc, { registries = loadRegistries(), spacing = loadSpacing() } = {}) {
  const restriction = restrictionReport(registries);
  const verdict = check(doc, { registries });
  if (!verdict.ok) {
    const findings = [
      {
        code: "not-valid",
        severity: "blocking",
        path: "",
        message: `the canonical validator rejects this document (${verdict.errors
          .map((e) => e.code ?? e.message ?? String(e))
          .join(", ")}); fix that before reading quality findings`,
      },
    ];
    return { findings, worst: worst(findings), restriction };
  }

  const findings = [];
  const add = (code, severity, path, message) => findings.push({ code, severity, path, message });

  (doc.pages ?? []).forEach((page, i) => {
    if (!(page.root?.children ?? []).length) {
      add("empty-page", "advisory", `pages[${i}]`, `page "${page.name}" has no content under its root`);
    }
  });

  for (const { node, path } of nodesOf(doc)) {
    for (const [key, value] of Object.entries(node.props ?? {})) {
      if (DIMENSION_PROPS.has(key) && !(typeof value === "string" && value in spacing)) {
        add(
          "raw-dimension",
          "blocking",
          `${path}.props.${key}`,
          `${key} is ${JSON.stringify(value)}; a distance must name a spacing token so a preset change moves it`,
        );
      }
    }
    if (node.kind === "component") {
      const name = String(node.ref).split(":")[1];
      for (const [prop, why] of NAME_RULES[name] ?? []) {
        // An OMITTED name is not a missing one: `validateProps` and the exporter both read the adapter's
        // default for it, and apps/web's omitted-props.test.ts asserts every one of those is announceable.
        if (!Object.hasOwn(node.props ?? {}, prop)) continue;
        const value = node.props[prop];
        if (typeof value !== "string" || !value.trim()) add("missing-accessible-name", "blocking", `${path}.props.${prop}`, why);
      }
    }
    const captions = (node.children ?? [])
      .map((c) => c.props?.caption)
      .filter((c) => typeof c === "string" && c.trim());
    const seen = new Set();
    for (const caption of captions) {
      if (seen.has(caption)) {
        add("duplicate-sibling-caption", "advisory", path, `two sibling nodes are both captioned "${caption}", so neither can be told from the other`);
      }
      seen.add(caption);
    }
    if (doc.provenance && Object.keys(doc.provenance).length && !doc.provenance[node.id]) {
      add("provenance-gap", "advisory", path, `${node.id} carries no provenance record although this document attributes other nodes`);
    }
  }

  return { findings, worst: worst(findings), restriction };
}

/**
 * The specialist-restricted position, stated rather than implied.
 *
 * The owner's definition is "verified commercial pro entries". Measured against
 * docs/business-capabilities.json: there are eight Pro rows, every one of them `planned` with an
 * empty `evidence` array, so **nothing is verified and the restricted set is currently empty**.
 *
 * And it cannot be applied to a document at all. A Pro row is a capability, not a component:
 * "DataGrid advanced" has no `component:` reference and its `parts` are feature names in prose, so
 * nothing a Create document can hold names one. The opposite direction is the trap — "DataGrid
 * advanced" lists `dependsOn: ["DataGrid"]`, and propagating restriction along that edge would mark
 * the Core grid restricted because a planned Pro row sits above it. MIT Core stays unrestricted, so
 * this function reports and never classifies.
 */
export function restrictionReport(registries = loadRegistries()) {
  const facts = restrictionFacts(registries);
  return {
    ...facts,
    rows: restrictedCapabilities(registries).map(({ family, name, status }) => ({ family, name, status })),
    appliesToDocuments: false,
    reason:
      facts.verified === 0
        ? `all ${facts.total} Pro rows are planned with no evidence, so no entry is a verified commercial pro entry yet`
        : `${facts.verified} of ${facts.total} Pro rows carry evidence; a document still cannot reference a capability row`,
  };
}
