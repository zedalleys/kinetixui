/**
 * contracts.d.mts — the types of contracts.mjs, and the v1 document shape the engines are native to.
 *
 * Why this file exists: `allowJs` lets TypeScript infer these modules from their JavaScript, and the
 * inference it reaches for a document built at runtime is `{ pages: object[] }`. Every one of the 72
 * errors M5.54 reported was a consequence — `doc.pages[0].root` does not exist on `object` — so the
 * repair is to state the boundary once, not to annotate 72 call sites or silence them.
 *
 * Why the v1 type lives HERE and not beside the v2 `Document` in apps/web's create-studio/model.ts:
 * these engines are v1-native (`SCHEMA_VERSION = 1`), they are repository scripts that node runs
 * directly, and a declaration under scripts/ must not import from the application. model.ts keeps
 * v2, composed from the same schema plus its extension; this keeps v1.
 *
 * These types are NOT a second structural source. docs/create/create-project.schema.json remains the
 * only one, and `create-project-v1-types.test.ts` reads that file and asserts this declaration
 * against it — every v1 node kind, every required property and the schemaVersion const — so a
 * divergence fails a test rather than waiting to be noticed.
 */

/** `^proj_[A-Za-z0-9_-]{8,64}$` */
export type ProjectId = string;
/** `^page_[a-z0-9][a-z0-9_-]{0,62}$` */
export type PageId = string;
/** `^node_[1-9][0-9]{0,9}$` */
export type NodeId = string;
/** `^domain:[a-z][a-z0-9-]*$` */
export type DomainRef = string;
/** `^block:[a-z][a-z0-9-]*$` */
export type BlockRef = string;
/** `^component:[A-Z][A-Za-z0-9]*$` */
export type ComponentRef = string;
/** `^[0-9]{4}-[0-9]{2}-[0-9]{2}T..Z$` */
export type Timestamp = string;

/** Scalars and shallow arrays of scalars. Rendered output and code are never stored. */
export type PropValue = string | number | boolean | null | Array<string | number | boolean>;
export type Props = Record<string, PropValue>;

export type BlockNode = { id: NodeId; kind: "block"; ref: BlockRef; props?: Props; children?: CreateNode[] };
export type ComponentNode = { id: NodeId; kind: "component"; ref: ComponentRef; props?: Props; children?: CreateNode[] };
/** A named hole: it has no ref, because a slot refers to nothing. */
export type SlotNode = { id: NodeId; kind: "slot"; name: string; children?: CreateNode[] };
/** Three kinds in v1. `layout` is deliberately absent — it arrives with the v2 extension. */
export type CreateNode = BlockNode | ComponentNode | SlotNode;

export type CreatePage = { id: PageId; name: string; route: string; root: CreateNode };

export type DesignSystem = {
  preset: string;
  overrides?: { tokens?: Record<string, string>; typography?: Record<string, string> };
};

export type FigmaBinding = {
  fileKey: string;
  pageNodeId: string;
  nodeIds: Record<PageId, string>;
  lastSyncedAt: Timestamp;
  lastSyncedDigest: string;
};

export type ProvenanceRecord = { by: "human" | "ai"; at: Timestamp; requestId?: string; model?: string };

export type CreateProjectV1 = {
  schemaVersion: 1;
  id: ProjectId;
  name: string;
  domain: DomainRef;
  designSystem: DesignSystem;
  pages: CreatePage[];
  nextNodeId: number;
  retiredNodeIds?: NodeId[];
  figmaBinding?: null | FigmaBinding;
  provenance?: Record<NodeId, ProvenanceRecord>;
};

export type ValidationError = { code: string; path: string; message: string };
/** The validator's verdict: a boolean plus its errors, so engines fail closed uniformly. */
export type Verdict = { ok: boolean; errors: ValidationError[]; result: { errors?: ValidationError[] } };

export type IdentifierSpace = { source: string; ids: Set<string>; normalise?: (name: string) => string };

/**
 * What an engine reads when it only resolves identifiers. `buildBlueprint` and `catalogue` need
 * exactly this — `grep -o 'registries\.[a-z]*' blueprint.mjs` answers `registries.spaces` and
 * nothing else — so requiring the capability families of them would reject the scoped registries the
 * request path builds, which is what `registries as never` in the suites was working around.
 */
export type IdentifierSpaces = { spaces: Record<string, IdentifierSpace> };

/** What `loadRegistries()` returns: the spaces, plus the capability families the audit reads. */
export type Registries = IdentifierSpaces & {
  capabilities: { families?: Array<{ id: string; capabilities?: Array<Record<string, unknown>> }> };
  blocks?: Record<string, unknown>;
  components?: Record<string, unknown>;
};

export declare const SCHEMA_VERSION: 1;
export declare const SEMANTIC_CODES: Record<string, string>;
export declare function validateCreateProject(doc: unknown, options?: object): { errors?: ValidationError[] };
export declare function serialize(doc: unknown): string;
export declare function loadRegistries(): Registries;
export declare function kebab(name: string): string;
export declare const ROOT: string;
export declare function allocator(start?: number): { mint(): NodeId; frontier(): number };
export declare function catalogue(registries?: IdentifierSpaces): {
  domains: string[];
  capabilities: string[];
  blocks: string[];
  components: string[];
};
export declare function restrictedCapabilities(registries?: Registries): Array<{
  family: string; name: string; status: string; evidence: string[]; dependsOn: string[];
}>;
export declare function restrictionFacts(registries?: Registries): {
  total: number; planned: number; verified: number; coreDependencies: string[];
};
export declare const restrictedByDependency: () => false;
export declare function check(doc: unknown, options?: object): Verdict;
