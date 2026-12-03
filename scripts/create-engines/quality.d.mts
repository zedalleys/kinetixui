/**
 * quality.d.mts — the types of quality.mjs.
 *
 * `inspect`'s own JSDoc says `@returns {{ findings: object[], worst: string|null, restriction: object }}`,
 * and `object[]` is why `findings.filter((f) => f.severity === ...)` was a type error at every call
 * site. A finding is minted in exactly one place — `const add = (code, severity, path, message) =>
 * findings.push({ code, severity, path, message })` (quality.mjs:117) — so that is its shape.
 */
import type { Registries } from "./contracts.d.mts";

export type Severity = "blocking" | "advisory";
export type Finding = { code: string; severity: Severity; path: string; message: string };

export type RestrictionReport = {
  total: number;
  planned: number;
  verified: number;
  coreDependencies: string[];
  applicable: boolean;
  note?: string;
};

export type Inspection = { findings: Finding[]; worst: Severity | null; restriction: RestrictionReport };

/** Per component, the properties an accessible name may come from, each with the reason. */
export declare const NAME_RULES: Record<string, Array<[string, string]>>;
export declare const CODES: string[];
export declare const SEVERITY: { blocking: 2; advisory: 1 };
export declare const worst: (findings: Finding[]) => Severity | null;
export declare function inspect(
  doc: unknown,
  options?: { registries?: Registries; spacing?: unknown },
): Inspection;
export declare function restrictionReport(registries?: Registries): RestrictionReport;
