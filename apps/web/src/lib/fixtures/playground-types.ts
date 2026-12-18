import type { VariantGroup } from "./variant-source";

export type { PlaygroundEntry, PlaygroundGroup, FlagControl, NumberControl, ChoiceControl, PropOrigin } from "./playground-catalogue";
export type { VariantGroup } from "./variant-source";

/**
 * slug → the variant groups read from that component's source.
 *
 * The map is computed on the server (it reads files) and handed to the client panel whole, so the panel
 * never has to ask for a component's variants and never has a state where it has an entry but not its
 * controls.
 */
export type VariantGroupsBySlug = Record<string, VariantGroup[]>;
