/**
 * blueprint.d.mts — the types of blueprint.mjs.
 *
 * `buildBlueprint`'s JSDoc already says `@returns {{ doc: object, provenanceCount: number }}`, and
 * `object` is exactly what made every `doc.pages[0].root` a type error. The document it returns is a
 * v1 CreateProject, so that is what this says.
 *
 * The provider shape is NOT invented here: `PROVIDER_CONTRACT` in blueprint.mjs states it in prose
 * ("({ brief, catalogue }) => { domain, name, pages: [{ name, sections: [{ kind, ref, props }] }] }")
 * and `assertProvider` enforces the three keys at runtime. This is that contract, typed.
 */
import type { CreateProjectV1, IdentifierSpaces, Props } from "./contracts.d.mts";

export type Catalogue = { domains: string[]; capabilities: string[]; blocks: string[]; components: string[] };

/**
 * `kind` is ADVISORY and optional: blueprint.mjs never reads it (grep `section.kind` — no hits), it
 * derives the identifier space from the ref's prefix and throws on anything that is neither
 * `block:` nor `component:`. Declaring it required was my own error, and it made every provider in
 * the repository — including the engine's own mock — fail to typecheck against its contract.
 *
 * `props` is `Props`, because the engine copies a section's props straight onto the node and the
 * schema's `propValue` admits scalars and shallow arrays of scalars only. A provider handing over
 * anything else builds a document the validator rejects, which is the behaviour to keep.
 */
export type ProposedSection = { ref: string; kind?: "component" | "block"; props?: Props };
export type ProposedPage = { name: string; sections: ProposedSection[] };
export type Proposal = { domain: string; name?: string; pages: ProposedPage[] };

/** The three keys `assertProvider` requires. A provider missing one throws, by design. */
export type Provider = {
  id: string;
  model: string;
  propose(input: { brief: string; catalogue: Catalogue }): Proposal;
};

export declare const PROVIDER_CONTRACT: { id: string; model: string; propose: string };
export declare function assertProvider(provider: unknown): void;

export declare const pascal: (slug: string) => string;
export declare function hash32(text: string): number;
export declare function rng(seed: number): () => number;
export declare const words: (brief: string) => string[];

export declare function mockProvider(options?: {
  seed?: number;
  pageCount?: number;
  sectionsPerPage?: number;
}): Provider;

export declare function buildBlueprint(input?: {
  brief?: string;
  provider?: Provider;
  preset?: string;
  now?: string;
  registries?: IdentifierSpaces;
  requestId?: string;
}): { doc: CreateProjectV1; provenanceCount: number };
