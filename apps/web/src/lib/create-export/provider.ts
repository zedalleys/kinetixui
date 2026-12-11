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
import { ADAPTERS, type Props } from "../create-studio/registry";
import { EXPORTABLE_COMPONENTS } from "./adapter";

type Proposal = {
  name: string;
  domain: string;
  pages: { name: string; sections: { kind?: "component" | "block"; ref: string; props?: Props }[] }[];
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
function propsFor(ref: string, flavour: string): Props {
  const adapter = ADAPTERS[ref];
  // `Props` is the registry's own type, whose values are exactly the schema's `propValue`:
  // scalars and shallow arrays of scalars. A looser `unknown` here let a provider build a document
  // the validator would reject, and hid that from the typechecker.
  const props: Props = { ...adapter.defaults };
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

/**
 * contractProvider — the capability contract's own generator: plans components AND composable blocks.
 *
 * `exportableProvider` above draws from components only, and the engine's `mockProvider` draws from
 * blocks only. Neither is wrong for what it was built for, and together they are the shape of the
 * M5.53 diagnosis: a generator that knows half the surface. This one plans from the whole contract,
 * which is what A4 means by capability-aware — the request carries the surface, and the plan uses it.
 *
 * The business-purpose discovery for the brief's domain decides WHICH parts, within the contract:
 * `preferred` is the component and block identities the domain's shipping workflows actually
 * cite. So an agriculture application reaches for what the agriculture workflows name, and a generator
 * given a domain whose workflows cite nothing exportable falls back to the whole contract rather than
 * planning nothing. Nothing outside the contract is ever planned, and the exporter still checks.
 *
 * Still local, still seeded, still no network and no paid request.
 */
export function contractProvider({
  seed = 1,
  pageCount = 2,
  perPage = 3,
  components = EXPORTABLE_COMPONENTS as readonly string[],
  blocks = [] as readonly string[],
  preferred = [] as readonly string[],
} = {}) {
  return {
    id: "contract-aware-local",
    model: "contract-aware-local@1",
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
      const flavour = (terms.find((t) => t.length > 5) ?? domain).replace(/[^a-z]/g, "");

      // Candidates are (kind, id) pairs over the whole contract. A preferred entry is listed twice,
      // so discovery raises its odds without ever excluding the rest of the contract — a hard filter
      // would make a domain with thin workflow citations generate a thinner application than the
      // repository can actually build.
      const pool: { kind: "component" | "block"; id: string }[] = [
        ...components.map((id) => ({ kind: "component" as const, id })),
        ...blocks.map((id) => ({ kind: "block" as const, id })),
      ];
      // `preferred` may arrive as refs (`component:AmountDisplay`, `block:receipt`) from the
      // capability contract or as the bare ids this pool uses, because the contract, the catalogue
      // and this pool are three namespaces for the same components. Normalising here is what makes
      // the weighting apply at all: passing refs against bare ids matched nothing, so the A5
      // commerce fixture — the one domain whose discovery cites all four new components — planned
      // none of them and the preference looked like weak steering rather than absent steering.
      const wanted = new Set(preferred.map((entry) => entry.slice(entry.indexOf(":") + 1)));
      const weighted = [...pool, ...pool.filter((entry) => wanted.has(entry.id))]
        .sort((a, b) => `${a.kind}:${a.id}`.localeCompare(`${b.kind}:${b.id}`));

      const names = ["Home", "Details", "Settings", "Reports"].slice(0, Math.max(1, pageCount));
      return {
        name: (brief.split(/\s+/).find((w) => w.length > 4) ?? "Application").replace(/[^A-Za-z]/g, "") || "Application",
        domain,
        pages: names.map((name, page) => ({
          name,
          sections: Array.from({ length: Math.max(0, perPage) }, (_, i) => {
            const entry = weighted[(hash(`${seed}|${brief}|${name}|${i}`) + page * 2 + i) % weighted.length];
            return entry.kind === "component"
              ? { ref: `component:${entry.id}`, props: propsFor(`component:${entry.id}`, flavour) }
              : { kind: "block" as const, ref: `block:${entry.id}`, props: { caption: entry.id.replace(/-/g, " ") } };
          }),
        })),
      };
    },
  };
}
