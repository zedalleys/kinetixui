/**
 * blocks.ts — B3: a block as a deterministic composition, and the honest boundary of that idea.
 *
 * The Studio v2 model has no block node kind, and adding one would be a new canonical schema. So a
 * block is not exported as a block: it is EXPANDED, before validation, into the same supported
 * components everything else is made of. The expansion runs on the canonical v1 document, mints ids
 * from the document's own allocator, and copies the expanded node's provenance onto every node it
 * produces — so the result is an ordinary document that the canonical validator accepts for ordinary
 * reasons, and nothing downstream needs to know a block was involved.
 *
 * An expansion is a FLAT RUN OF COMPONENTS spliced into the block node's place, with no wrapper, and
 * that is a constraint rather than a simplification. Two measured facts set it:
 *
 *   - v1 has no `layout` node kind. create-project.schema.json says so in as many words: "`layout`
 *     is deliberately absent: the repository has no canonical layout registry". A layout wrapper in
 *     a v1 document fails `.pages[n].root: matches none of the 3 oneOf alternatives`.
 *   - v2 permits exactly one slot, the page root (model.ts: "only the page-root slot is supported"),
 *     so a slot cannot be a wrapper either. And expansion cannot simply be deferred to v2, because
 *     `migrateDocument` runs `assertDocument`, which rejects any block before v2 is reached.
 *
 * So the composition reproduces the block's CONTENT and semantics, and the parent layout governs its
 * arrangement. Each mapping's `fidelity` says which of the block's own wrapper it loses, because an
 * expansion that dropped the grid and still called itself the block would be the overstatement this
 * milestone exists to end.
 *
 * Which blocks can be done this way is a measured question, not a matter of effort. Three can:
 *
 *   stat-cards   three Metrics, no state, no handlers       (apps/web/src/examples/blocks/stat-cards.tsx)
 *   alert-stack  three Alerts, no state, no handlers        (apps/web/src/examples/blocks/alert-stack.tsx)
 *   empty-state  two lines of text and a Button, no state   (apps/web/src/examples/blocks/empty-state.tsx)
 *
 * Three cannot, and the reason in each case is a contract the export model has no way to express:
 *
 *   order-summary  holds React state, derives a subtotal from it, and drives NumberInput through
 *                  onChange; a static expansion would show a total that never changes
 *   settings-list  composes List/ListItem/Separator, none of which has an adapter
 *   team-members   the same, plus a per-row action Button whose handler cannot be expressed
 *
 * The fidelity each expansion loses is recorded on the mapping rather than left for a reader to
 * notice: no expansion can carry an icon, because no adapter property holds a node. An expansion
 * that silently dropped the icon and claimed the block would be the overstatement this milestone is
 * supposed to end.
 */
import type { Props } from "../create-studio/registry";
import type { Document, Node as StudioNode } from "../create-studio/model";

/** The per-node provenance entry, as the canonical document declares it. */
type ProvenanceRecord = NonNullable<Document["provenance"]>[string];

/** A component node, and only a component node: see the header for why there is no wrapper. */
type Spec = { ref: string; props: Props };

export type BlockComposition = {
  id: string;
  label: string;
  /** The file the composition was read from, so a reader can compare them. */
  source: string;
  /** What the expansion cannot reproduce. Empty would be a claim of exactness. */
  fidelity: string[];
  industries: string[];
  /** Spliced into the block node's position, in this order. */
  nodes: readonly Spec[];
};

export type NotComposable = { id: string; reason: string };

const metric = (label: string, value: string, trend: string, change: string): Spec => ({
  ref: "component:Metric", props: { label, value, trend, change },
});
const alert = (title: string, description: string, variant: string): Spec => ({
  ref: "component:Alert", props: { title, description, variant },
});

export const BLOCK_COMPOSITIONS: readonly BlockComposition[] = Object.freeze([
  {
    id: "stat-cards",
    label: "Stat cards",
    source: "apps/web/src/examples/blocks/stat-cards.tsx",
    fidelity: [
      "the three lucide icons are not reproduced: no adapter property carries a node",
      "the block's own responsive 1/2/3-column grid is not reproduced: the parent layout arranges the three Metrics",
    ],
    industries: ["enterprise administration", "education", "e-commerce", "agriculture"],
    nodes: [
      metric("Revenue", "$45,231", "up", "12.5%"),
      metric("Active users", "2,420", "up", "8.1%"),
      metric("Churn", "1.2%", "down", "0.3%"),
    ],
  },
  {
    id: "alert-stack",
    label: "Alert stack",
    source: "apps/web/src/examples/blocks/alert-stack.tsx",
    fidelity: [
      "the block constrains itself to max-w-md and sets its own 12px gap; an expansion inherits the parent layout's width and spacing",
    ],
    industries: ["healthcare", "agriculture", "IoT"],
    nodes: [
      alert("Heads up", "You can add components to your app using the CLI.", "default"),
      alert("Payment failed", "Update your billing details to keep your subscription active.", "destructive"),
      alert("Changes saved", "", "success"),
    ],
  },
  {
    id: "empty-state",
    label: "Empty state",
    source: "apps/web/src/examples/blocks/empty-state.tsx",
    fidelity: [
      "the Inbox icon is not reproduced: no adapter property carries a node",
      "the dashed border, centred alignment and 4rem vertical padding are the block's own classes, not adapter properties",
      "the block's <h3> becomes a CardTitle, which is the heading the Card component itself ships",
    ],
    industries: ["enterprise administration", "education", "e-commerce", "healthcare"],
    nodes: [
      { ref: "component:Card", props: { title: "No messages yet", description: "When someone messages you, it'll show up here." } },
      { ref: "component:Button", props: { text: "Start a conversation", variant: "Primary", size: "md", disabled: false } },
    ],
  },
]);

export const NOT_COMPOSABLE: readonly NotComposable[] = Object.freeze([
  { id: "order-summary", reason: "holds React state and derives a subtotal from it; NumberInput is driven by onChange, and a static expansion would paint a total that never changes" },
  // M5.54 A6 examined the two remaining blocks the business-purpose workflows cite, to see whether
  // either could be the two additional block mappings A6 allows. Neither can, and adding something
  // else instead would be increasing coverage to reach a number.
  { id: "boarding-pass", reason: "composes nine PassCard subcomponents plus Tag and ReferenceCode; PassCard has no adapter, and a boarding pass without its pass anatomy is a different thing wearing the name" },
  { id: "receipt", reason: "its three actions (download, print, share) are buttons with handlers, and the export model emits no handler, so the expansion would paint three controls that do nothing" },
  { id: "settings-list", reason: "composes List, ListItem and Separator, none of which has an adapter" },
  { id: "team-members", reason: "composes List, ListItem and Separator, and gives each row an action Button whose handler cannot be expressed" },
]);

export const COMPOSABLE_BLOCKS = Object.freeze(BLOCK_COMPOSITIONS.map((b) => b.id));
const BY_ID = new Map(BLOCK_COMPOSITIONS.map((b) => [b.id, b]));

export type Expansion = { blockId: string; nodeId: string; producedNodeIds: string[] };

// The canonical v2 node type, from the module that composes the schema and its v2 extension.
// A local structural copy was a third derivation of the same shape, with nothing checking it
// against the other two.
type Node = StudioNode;

/**
 * Replace every composable block node with its composition. The document's own `nextNodeId` is the
 * allocator, so ids stay unique in the one place the schema requires them to be, and each produced
 * node inherits the block node's provenance entry — a node without one is a `provenance-gap`
 * rejection, which is the right rejection for output nobody can account for.
 */
export function expandBlocks(doc: unknown): { document: Document; expansions: Expansion[]; unexpanded: string[] } {
  // The input is a document; cloning it does not make it a narrower thing. The cast used to name
  // only the three members this function touches, which made the return `unknown` for every caller.
  const clone = structuredClone(doc) as Document;
  let next = clone.nextNodeId ?? 1;
  const expansions: Expansion[] = [];
  const unexpanded: string[] = [];
  const provenance = clone.provenance ?? {};

  // `inherit` is the block node's own provenance entry, which the produced nodes inherit: a node
  // without one is a `provenance-gap` rejection. Typed as the record it is, not as unknown.
  const build = (spec: Spec, inherit: ProvenanceRecord | undefined, produced: string[]): Node => {
    const id = `node_${next++}`;
    produced.push(id);
    if (inherit !== undefined) provenance[id] = structuredClone(inherit);
    return { id, kind: "component", ref: spec.ref, props: { ...spec.props } };
  };

  /**
   * Children are rebuilt rather than mapped, because one block node becomes SEVERAL nodes: a map
   * cannot change a list's length, and quietly keeping only the first was the easy wrong answer here.
   */
  const expandChildren = (children: Node[]): Node[] => {
    const out: Node[] = [];
    for (const child of children) {
      if (child.kind === "block") {
        const id = String(child.ref ?? "").replace(/^block:/, "");
        const composition = BY_ID.get(id);
        if (!composition) {
          unexpanded.push(child.ref ?? id);
          out.push(child);
          continue;
        }
        const produced: string[] = [];
        const inherit = provenance[child.id];
        for (const spec of composition.nodes) out.push(build(spec, inherit, produced));
        delete provenance[child.id];
        expansions.push({ blockId: id, nodeId: child.id, producedNodeIds: produced });
        continue;
      }
      out.push(child.children ? { ...child, children: expandChildren(child.children) } : child);
    }
    return out;
  };

  const walk = (root: Node): Node => {
    if (root.kind === "block")
      // A page root that is itself a block cannot be spliced into anything, and v1 allows no wrapper
      // to put the expansion in, so it is left alone and reported.
      { unexpanded.push(root.ref ?? "block:?"); return root; }
    return root.children ? { ...root, children: expandChildren(root.children) } : root;
  };

  clone.pages = clone.pages.map((page) => ({ ...page, root: walk(page.root) }));
  clone.nextNodeId = next;
  if (clone.provenance) clone.provenance = provenance;
  return { document: clone, expansions, unexpanded };
}
