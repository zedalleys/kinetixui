/**
 * provider.ts — a deterministic provider that proposes only what the exporter can express.
 *
 * The M5.50 mock provider proposes across the whole catalogue, which is right for a blueprint and
 * wrong for an export fixture: almost every block it picks is unexportable, so every run would end
 * in refusal and the export path would never be exercised. This provider satisfies the same
 * `PROVIDER_CONTRACT` and draws from the five adapter-backed components instead.
 *
 * It is a SEPARATE provider rather than an option added to the existing one, because the M5.50
 * engine is a candidate under its own identity and editing it would make this milestone's work part
 * of it. Nothing here calls a model: the same seeded arithmetic, no network.
 */
import { ADAPTERS } from "../create-studio/registry";
import { EXPORTABLE_COMPONENTS } from "./adapter";

type Proposal = {
  name: string;
  domain: string;
  pages: { name: string; sections: { ref: string; props?: Record<string, unknown> }[] }[];
};

/**
 * Props come from the registry's own defaults, with only TEXT controls reworded.
 *
 * The first version of this file hardcoded them, and wrote `variant: "default"` for a Button whose
 * registry enum is `Primary | Secondary | Outline | Destructive | Ghost | Link`. Every blueprint
 * that happened not to pick a Button exported fine, so the bug stayed hidden until the provider
 * became brief-sensitive and started choosing one — a reminder that a hand-copied default is a
 * second source of truth with a delay fuse. Enumerated values are now never invented here.
 */
function propsFor(ref: string, flavour: string): Record<string, unknown> {
  const adapter = ADAPTERS[ref];
  const props: Record<string, unknown> = { ...adapter.defaults };
  for (const [key, control] of Object.entries(adapter.controls)) {
    if (control.type !== "text") continue;
    const current = props[key];
    if (typeof current === "string" && current.trim()) props[key] = `${current}`;
  }
  // One brief-derived word, placed only where a text control already exists, so the generated app
  // reads as the application that was asked for without inventing a prop the component lacks.
  if (typeof props.title === "string") props.title = `${flavour} overview`;
  if (typeof props.description === "string") props.description = `What this ${flavour} page shows`;
  if (typeof props.text === "string" && ref === "component:Button") props.text = "Continue";
  return props;
}

const hash = (text: string) => {
  let h = 0x811c9dc5;
  for (const ch of text) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
};

export function exportableProvider({ seed = 1, pageCount = 2, perPage = 3 } = {}) {
  return {
    id: "exportable-mock",
    model: "exportable-mock@1",
    propose({ brief, catalogue }: { brief: string; catalogue: { domains: string[] } }): Proposal {
      const terms = [...new Set(String(brief).toLowerCase().match(/[a-z]{3,}/g) ?? [])];
      const score = (domain: string) => {
        const parts = domain.split("-");
        let n = 0;
        for (const term of terms) {
          if (parts.includes(term)) n += 2;
          else if (parts.some((p) => p.length >= 4 && (p.startsWith(term) || term.startsWith(p)))) n += 1;
        }
        return n;
      };
      const domain = [...catalogue.domains].sort((a, b) => score(b) - score(a) || a.localeCompare(b))[0];
      const names = ["Home", "Details", "Settings", "Reports"].slice(0, Math.max(1, pageCount));
      const flavour = (terms.find((t) => t.length > 5) ?? domain).replace(/[^a-z]/g, "");
      const pool = [...EXPORTABLE_COMPONENTS];
      return {
        name: (brief.split(/\s+/).find((w) => w.length > 4) ?? "Application").replace(/[^A-Za-z]/g, "") || "Application",
        domain,
        pages: names.map((name, page) => ({
          name,
          sections: Array.from({ length: Math.max(0, perPage) }, (_, i) => {
            // The brief is part of the key. Without it every fixture chose the same components —
            // five end-to-end runs that differed only in domain, which looks like five results and
            // is really one. Determinism means the same brief gives the same app, not that every
            // brief gives the same app.
            const pick = pool[(hash(`${seed}|${brief}|${name}|${i}`) + page * 2 + i) % pool.length];
            return { ref: `component:${pick}`, props: propsFor(`component:${pick}`, flavour) };
          }),
        })),
      };
    },
  };
}
