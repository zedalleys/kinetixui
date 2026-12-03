/**
 * pipeline.d.mts — the types of the two pipeline.mjs functions create-export imports.
 *
 * Only these two are declared: a declaration for a function nobody imports would be an unverified
 * claim about its shape, and this file is meant to be checked against the runtime.
 */
import type { Registries } from "./contracts.d.mts";
import type { FigmaOp } from "./figma-compiler.d.mts";

export type RequirementClassification = {
  supported: string[];
  /** Pro-tier capability names: present in the catalogue, but no verified commercial entry. */
  unverifiedPro: string[];
  unknown: string[];
  verifiedProEntries: number;
  proEntries: number;
};

export type FigmaReconciliation = { conflicts: string[]; basis: string };

/**
 * `requirements` is `readonly`: the function only iterates it (`for (const want of requirements)`,
 * pipeline.mjs:105) and never writes. Declaring it mutable made every caller holding a
 * `readonly string[]` — which is what the request path carries — fail to typecheck.
 */
export declare function classifyRequirements(
  requirements: readonly string[],
  registries?: Registries,
): RequirementClassification;
export declare function reconcileFigma(
  previous: { ops: FigmaOp[] } | null | undefined,
  next: { ops: FigmaOp[] },
): FigmaReconciliation;
