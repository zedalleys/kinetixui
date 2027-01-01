/**
 * test-support.ts — typed accessors for the parts of a Create document a test asserts about.
 *
 * Why these exist rather than casts: the canonical schema makes `children`, `props` and
 * `provenance` OPTIONAL, and a slot node has no `ref` at all. That is correct, and a test that
 * reaches for one of them is relying on something it believes the generator produced. Each accessor
 * states that belief and THROWS when it does not hold, so a document that stopped carrying what the
 * test is about fails the test instead of quietly reading as zero children, zero nodes or
 * `undefined`. `?? {}` and `!` would both have turned an absence into a passing number.
 *
 * Nothing here is exported to production code: it is used by the create-export suites only.
 */
import type {
  CreateNode,
  ComponentNode,
  CreatePage,
  CreateProjectV1,
  ProvenanceRecord,
} from "../../../../../scripts/create-engines/contracts.mjs";

type AnyDoc = { pages?: CreatePage[]; provenance?: Record<string, ProvenanceRecord> };

export function pageAt(doc: AnyDoc, index = 0): CreatePage {
  const page = doc.pages?.[index];
  if (!page) throw new Error(`test-support: the document has no page at index ${index}`);
  return page;
}

/** The children of a page's root. Absent children are a failure, not an empty list. */
export function childrenOf(doc: AnyDoc, pageIndex = 0): CreateNode[] {
  const root = pageAt(doc, pageIndex).root;
  if (!root.children) throw new Error(`test-support: page ${pageIndex}'s root carries no children`);
  return root.children;
}

export function childAt(doc: AnyDoc, pageIndex: number, childIndex: number): CreateNode {
  const children = childrenOf(doc, pageIndex);
  const child = children[childIndex];
  if (!child) throw new Error(`test-support: page ${pageIndex} has no child at index ${childIndex}`);
  return child;
}

/** The same child, narrowed to a component node, which is the only kind carrying props and a ref. */
export function componentAt(doc: AnyDoc, pageIndex: number, childIndex: number): ComponentNode {
  const child = childAt(doc, pageIndex, childIndex);
  if (child.kind !== "component")
    throw new Error(`test-support: page ${pageIndex} child ${childIndex} is a ${child.kind}, not a component`);
  return child;
}

/** Provenance, which the schema makes optional and the blueprint engine always writes. */
export function provenanceOf(doc: AnyDoc): Record<string, ProvenanceRecord> {
  if (!doc.provenance) throw new Error("test-support: the document carries no provenance");
  return doc.provenance;
}

/** Every top-level child's ref, in order. A slot has no ref, so it contributes nothing. */
export function topLevelRefs(doc: CreateProjectV1): string[] {
  return (doc.pages ?? []).flatMap((page) =>
    (page.root.children ?? []).flatMap((child) => ("ref" in child ? [child.ref] : [])),
  );
}
