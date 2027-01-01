/**
 * adapter.ts — the bounded bridge from a validated canonical blueprint to the recovered exporter.
 *
 * The pipeline produces CreateProject **v1**; the recovered exporter consumes the Studio's
 * CreateProject **v2** `Document`. `migrateDocument` on merged main already converts one to the
 * other, so this file adds no schema and no migration of its own — it decides what may be handed
 * over, and says why for everything it refuses.
 *
 * The refusal is the substance here. Measured against `ADAPTERS` in create-studio/registry.ts, the
 * Studio model supports a small, declared set of refs — components plus three layouts — against 109
 * catalogue components and 22 blocks. (This sentence said "eight refs: five components and three
 * layouts" until M5.17 Lane G. That was true when it was written and false from `16a6d1a4` onward,
 * which is what a hard-coded number in a comment does: `EXPORTABLE_REFS` below is derived from the
 * registry precisely so the count is never restated, and the count belongs in the two tests that
 * assert it, where a change reddens something.) So the exportable subset is small, and the v2 model
 * rejects a block outright — "block editing is not supported in M1". A blueprint full of blocks is therefore not a
 * blueprint that failed to export; it is one this exporter was never able to express, and the
 * difference belongs in a diagnostic rather than in a thrown error or an optimistic partial file.
 */
import { ADAPTERS } from "../create-studio/registry";
import { migrateDocument, type Document } from "../create-studio/model";
import { exportReact, type ReactExport } from "./recovered/react-export";

/** Derived from the registry, never restated: a hand-written list would drift the day one is added. */
export const EXPORTABLE_REFS = Object.freeze(Object.keys(ADAPTERS).sort());
export const EXPORTABLE_COMPONENTS = Object.freeze(
  EXPORTABLE_REFS.filter((ref) => ref.startsWith("component:")).map((ref) => ref.slice("component:".length)),
);

export type ExportDiagnostic = {
  code: "unsupported-block" | "unsupported-component" | "unsupported-node-kind" | "migration-rejected" | "export-threw";
  severity: "blocking";
  nodeId?: string;
  ref?: string;
  message: string;
};

export type ExportOutcome =
  | { status: "exported"; output: ReactExport; document: Document; diagnostics: [] }
  | { status: "refused"; diagnostics: ExportDiagnostic[] };

/** What in this document the exporter cannot express. Empty means it can export all of it. */
export function exportBlockers(doc: unknown): ExportDiagnostic[] {
  const out: ExportDiagnostic[] = [];
  const pages = (doc as { pages?: unknown[] })?.pages ?? [];
  const walk = (node: Record<string, unknown>) => {
    const ref = typeof node.ref === "string" ? node.ref : undefined;
    const id = String(node.id ?? "?");
    if (node.kind === "block") {
      out.push({ code: "unsupported-block", severity: "blocking", nodeId: id, ref, message: `${ref ?? "a block"} is a block; the Studio model supports no blocks, so it cannot be exported as React.` });
    } else if (node.kind === "component") {
      if (ref && !EXPORTABLE_REFS.includes(ref)) {
        out.push({ code: "unsupported-component", severity: "blocking", nodeId: id, ref, message: `${ref} has no Studio adapter. Exportable components are ${EXPORTABLE_COMPONENTS.join(", ")}.` });
      }
    } else if (node.kind !== "slot" && node.kind !== "layout") {
      out.push({ code: "unsupported-node-kind", severity: "blocking", nodeId: id, message: `node kind ${JSON.stringify(node.kind)} is not something this exporter renders.` });
    }
    for (const child of (node.children as Record<string, unknown>[]) ?? []) walk(child);
  };
  for (const page of pages as { root?: Record<string, unknown> }[]) if (page.root) walk(page.root);
  return out;
}

/**
 * Export, or refuse with reasons. Never throws, and never returns source it could not stand behind.
 *
 * The order matters: blockers are computed from the v1 document BEFORE migration, because
 * `migrateDocument` throws one concatenated string for every offending node at once and a caller
 * cannot act on that. Migration still runs, and its refusal is recorded too — a document that
 * passes the blocker check and is then rejected by the canonical migration is a real finding about
 * this adapter, not something to paper over.
 */
export function exportToReact(v1: unknown): ExportOutcome {
  const blockers = exportBlockers(v1);
  if (blockers.length > 0) return { status: "refused", diagnostics: blockers };

  let document: Document;
  try {
    document = migrateDocument(v1);
  } catch (error) {
    return { status: "refused", diagnostics: [{ code: "migration-rejected", severity: "blocking", message: String((error as Error).message) }] };
  }
  try {
    return { status: "exported", output: exportReact(document), document, diagnostics: [] };
  } catch (error) {
    // The recovered exporter throws for anything its switch does not cover. Reaching here means the
    // blocker check and the exporter disagree, which is a defect in this file, so it says so.
    return { status: "refused", diagnostics: [{ code: "export-threw", severity: "blocking", message: `the recovered exporter refused a document the blocker check passed: ${String((error as Error).message)}` }] };
  }
}
