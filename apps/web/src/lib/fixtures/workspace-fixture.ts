/**
 * The synthetic application the workspace fixture inspects.
 *
 * Deliberately NOT produced by the generator: the generator, its schema and its exporters belong to
 * M5.56, and a fixture that called them would both overstep the ownership boundary and make this
 * surface's behaviour depend on an engine under active change. What this file provides is a document
 * of the SHAPE the workspace has to present — pages, blocks, components, props, quality findings,
 * export eligibility — so the experience can be designed and verified now.
 *
 * Every component and block slug below is checked against `components.manifest.json` and
 * `blocks.manifest.json` by `workspace-fixture.test.ts`, so the hierarchy cannot name an identity
 * KinetixUI does not have. No new public component or block identity is introduced here.
 */

export type FindingSeverity = "blocking" | "advisory";

export type WorkspaceFinding = {
  id: string;
  severity: FindingSeverity;
  title: string;
  detail: string;
  /** The node this finding is attached to, so the tree can mark it. */
  node: string;
};

export type WorkspaceNode = {
  id: string;
  /** `block` and `component` are catalogue identities; `page` and `region` are composition. */
  kind: "page" | "region" | "block" | "component";
  /** The catalogue slug for a block or component; null for composition nodes. */
  slug: string | null;
  label: string;
  props: Record<string, string>;
  children: WorkspaceNode[];
};

export type WorkspacePage = {
  id: string;
  route: string;
  title: string;
  root: WorkspaceNode;
};

export type ExportTarget = {
  id: string;
  label: string;
  eligible: boolean;
  /** Why it is not eligible, in words a reader can act on. Empty when eligible. */
  reason: string;
};

export type WorkspaceDocument = {
  name: string;
  domain: string;
  /** The domain's registry state, so the workspace cannot imply a published industry page. */
  domainHasPage: boolean;
  pages: WorkspacePage[];
  findings: WorkspaceFinding[];
  exports: ExportTarget[];
};

const node = (
  id: string,
  kind: WorkspaceNode["kind"],
  slug: string | null,
  label: string,
  props: Record<string, string> = {},
  children: WorkspaceNode[] = [],
): WorkspaceNode => ({ id, kind, slug, label, props, children });

/**
 * A clinic appointment application. Healthcare is a registered domain that carries ZERO shipping rows
 * in the discovery index, so this document is composed entirely from domain-neutral catalogue
 * identities and the workspace says so on screen. That is the honest version: the components exist,
 * the industry coverage does not.
 */
export const WORKSPACE_FIXTURE: WorkspaceDocument = {
  name: "Clinic appointments",
  domain: "healthcare",
  domainHasPage: false,
  pages: [
    {
      id: "page-schedule",
      route: "/schedule",
      title: "Book an appointment",
      root: node("schedule-root", "page", null, "Book an appointment", { route: "/schedule" }, [
        node("schedule-header", "region", null, "Header", {}, [
          node("schedule-page-header", "component", "page-header", "PageHeader", { title: "Book an appointment" }),
          node("schedule-breadcrumb", "component", "breadcrumb", "Breadcrumb", { items: "3" }),
        ]),
        node("schedule-main", "region", null, "Main", {}, [
          node("schedule-slots", "component", "time-slot-picker", "TimeSlotPicker", { step: "30m", timezone: "viewer" }),
          node("schedule-form", "component", "form", "Form", { fields: "4" }),
          node("schedule-confirm", "component", "button", "Button", { variant: "Primary", children: "Confirm" }),
        ]),
        node("schedule-aside", "region", null, "Aside", {}, [
          node("schedule-summary", "component", "description-list", "DescriptionList", { items: "5" }),
          node("schedule-notice", "component", "alert", "Alert", { variant: "default" }),
        ]),
      ]),
    },
    {
      id: "page-visits",
      route: "/visits",
      title: "Your visits",
      root: node("visits-root", "page", null, "Your visits", { route: "/visits" }, [
        node("visits-header", "region", null, "Header", {}, [
          node("visits-page-header", "component", "page-header", "PageHeader", { title: "Your visits" }),
        ]),
        node("visits-main", "region", null, "Main", {}, [
          node("visits-table", "component", "data-table", "DataTable", { rows: "12", sortable: "true" }),
          node("visits-empty", "component", "empty", "Empty", { title: "No visits yet" }),
          node("visits-pagination", "component", "pagination", "Pagination", { pages: "3" }),
        ]),
      ]),
    },
    {
      id: "page-monitoring",
      route: "/monitoring",
      title: "Monitoring",
      root: node("monitoring-root", "page", null, "Monitoring", { route: "/monitoring" }, [
        node("monitoring-main", "region", null, "Main", {}, [
          node("monitoring-metric", "component", "metric", "Metric", { label: "Resting heart rate", value: "62 bpm" }),
          node("monitoring-chart", "component", "chart", "Chart", { kind: "line", series: "1" }),
          node("monitoring-timeline", "component", "timeline", "Timeline", { events: "6" }),
        ]),
      ]),
    },
  ],
  findings: [
    {
      id: "finding-chart-axis",
      severity: "advisory",
      title: "Chart axis labels can collide below 360px",
      detail:
        "Measured on the Charts candidates, not here: the adaptive axis is still opt-in on main. A narrow " +
        "monitoring card should either opt in or drop to fewer ticks.",
      node: "monitoring-chart",
    },
    {
      id: "finding-empty-and-table",
      severity: "blocking",
      title: "A table and its empty state are both present in one region",
      detail:
        "Only one of DataTable and Empty can be correct at a time. The generated page has to choose by row " +
        "count, or a reader sees a table and a message saying there is nothing to see.",
      node: "visits-main",
    },
    {
      id: "finding-form-react-only",
      severity: "blocking",
      title: "Form is React-only",
      detail:
        "The Form family has no Angular implementation, so this page cannot be delivered on Angular as " +
        "composed. Angular parity is the binding constraint for most industry use cases.",
      node: "schedule-form",
    },
    {
      id: "finding-healthcare-rows",
      severity: "advisory",
      title: "Healthcare carries no shipping rows",
      detail:
        "The domain is registered in the discovery index and reaches zero capabilities, so nothing here is " +
        "evidence of healthcare coverage. Every identity used is domain-neutral.",
      node: "schedule-root",
    },
  ],
  exports: [
    { id: "react", label: "React source", eligible: true, reason: "" },
    {
      id: "angular",
      label: "Angular source",
      eligible: false,
      reason: "Form is React-only, and 29 of the 109 catalogue entries have no Angular implementation.",
    },
    {
      id: "figma",
      label: "Figma spec",
      eligible: true,
      reason: "",
    },
    {
      id: "swiftui",
      label: "SwiftUI source",
      eligible: false,
      reason: "@kinetixui/swiftui is not published, and TimeSlotPicker and DataTable have no native equivalent here.",
    },
  ],
};

/** Depth-first walk, so the tree, the inspector and the tests all agree on what a node is. */
export function walk(root: WorkspaceNode): WorkspaceNode[] {
  return [root, ...root.children.flatMap(walk)];
}

export function nodesOf(document: WorkspaceDocument): WorkspaceNode[] {
  return document.pages.flatMap((page) => walk(page.root));
}
