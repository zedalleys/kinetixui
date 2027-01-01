/**
 * omitted-props.test.ts: a node that omits a property exports with the adapter's default for it.
 *
 * The quality audit is plain Node and cannot read the adapters, so it accepts an omitted accessible
 * name on trust. These two assertions are that trust: every name it may accept has a default worth
 * announcing, and the exporter really does write it.
 */
import { describe, expect, it } from "vitest";
import { inspect, NAME_RULES } from "../../../../../scripts/create-engines/quality.mjs";
import { ADAPTERS, validateProps } from "../create-studio/registry";
import { exportToReact } from "./adapter";

const documentOf = (ref: string) => {
  const child = { id: "node_2", kind: "component", ref };
  const root = { id: "node_1", kind: "slot", name: "page", children: [child] };
  const record = () => ({ by: "ai", model: "omitted/1", requestId: "req_omitted", at: "2026-12-31T00:00:00Z" });
  return {
    schemaVersion: 1, id: "proj_omitted-props", name: "Omitted", domain: "domain:saas-admin",
    designSystem: { preset: "KX1_eyJ2IjoxfQ" },
    pages: [{ id: "page_home", name: "Home", route: "/", root }],
    nextNodeId: 3, provenance: { node_1: record(), node_2: record() },
  };
};

describe("omitted accessible names", () => {
  for (const [name, rules] of Object.entries(NAME_RULES)) {
    const ref = `component:${name}`;
    it(`${name}: the audit, the validator and the export agree`, () => {
      expect(inspect(documentOf(ref)).findings).toEqual([]);
      expect(validateProps(ref, {})).toEqual([]);
      const exported = exportToReact(documentOf(ref));
      if (exported.status !== "exported") throw new Error(JSON.stringify(exported.diagnostics));
      const { source } = exported.output;
      for (const [prop] of rules) {
        const fallback = ADAPTERS[ref].defaults[prop];
        expect(typeof fallback === "string" && fallback.trim().length > 0, `${ref}.${prop} has no usable default`).toBe(true);
        expect(source, `${ref}.${prop}`).toContain(String(fallback));
      }
    });
  }
});
