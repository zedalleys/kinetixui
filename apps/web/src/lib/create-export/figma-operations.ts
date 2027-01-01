/**
 * figma-operations.ts — the supported Figma operation schema, and the validation boundary the run's
 * stage 6 inspects through.
 *
 * Why a schema and not a serialiser. The reviewed parent `76c9fda7` wrote each operation down with a
 * generic serialiser: `Object.entries(op)` sorted, then `JSON.stringify`. That reads whatever an
 * object chooses to show. Three representations therefore logged innocuous text while carrying
 * something else, and stage 6 passed on all three:
 *
 *   1. a NON-ENUMERABLE own property — `Object.entries` does not see it;
 *   2. a SYMBOL-keyed property — `Object.entries` does not see it either;
 *   3. a nested value carrying its own `toJSON` — `JSON.stringify` calls it and logs what it returns.
 *
 * The compiler in this repository emits plain object literals built from JSON-derived data, so none
 * of the three can arise from it today. That is a property of the current compiler, not of the
 * inspection, and stage 6's whole purpose is to let a reader state what was attempted from the
 * record rather than from trust in the producer.
 *
 * So the inspection no longer asks an object to describe itself. It checks each operation against an
 * explicit schema of what `figma-compiler.mjs` actually produces, rejects anything else, and writes
 * the log from the fields it has already accepted. Every leaf is a string or a finite number, which
 * is why no `toJSON` can be reached: a value carrying one is an object, and an object is not a leaf.
 *
 * A rejected operation is REPORTED, not omitted — it keeps its line in the log, named with the
 * reason, and it fails the stage. An operation that vanished from the log would be indistinguishable
 * from an operation that was never attempted, which is the failure this module exists to remove.
 */

/** A field's accepted shape. `layout` is the one nested value the compiler emits. */
type FieldKind = "string" | "layout";

/**
 * The operations `inMemoryAdapter()` appends, read from `scripts/create-engines/figma-compiler.mjs`:
 *
 *   createFrame  { op, handle, name, nodeId? | (route, pageId)?, layout? }
 *   createText   { op, handle, characters, role, nodeId }
 *   appendChild  { op, parent, child }
 *
 * `op` itself is required on every operation and is not repeated in each entry.
 */
export const OPERATION_SCHEMA: Record<string, { required: Record<string, FieldKind>; optional: Record<string, FieldKind> }> = {
  createFrame: {
    required: { handle: "string", name: "string" },
    optional: { nodeId: "string", route: "string", pageId: "string", layout: "layout" },
  },
  createText: {
    required: { handle: "string", characters: "string", role: "string" },
    optional: { nodeId: "string" },
  },
  appendChild: {
    required: { parent: "string", child: "string" },
    optional: {},
  },
};

export type OperationIssue = { index: number; reason: string };

export type InspectedOperations = {
  /** One line per operation, in the compiler's own order. Never shorter than the operation list. */
  log: string[];
  /** Operations rejected by the schema, with the reason each was rejected. */
  issues: OperationIssue[];
  /** Operations carrying an absolute URL or a figma.com host in any string field. */
  remote: number;
};

/** The hosts an operation must never name. Compared as whole hostnames, never as substrings. */
const FIGMA_HOSTS = ["figma.com", "api.figma.com"];

/**
 * A plain object, and nothing cleverer. The prototype test rejects class instances and
 * null-prototype objects; the symbol and enumerability tests are the two concealment vectors that a
 * key walk cannot see. All three are structural: none of them calls anything on the value.
 */
function plainKeysOf(value: unknown): string[] | null {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return null;
  if (Object.getPrototypeOf(value) !== Object.prototype) return null;
  if (Object.getOwnPropertySymbols(value).length > 0) return null;
  const names = Object.getOwnPropertyNames(value);
  const enumerable = Object.keys(value as Record<string, unknown>);
  if (names.length !== enumerable.length) return null;
  return enumerable;
}

/**
 * `true` when a string names a remote target. Two independent rules, each reachable on its own:
 *
 *   1. ANY absolute URL, whatever its scheme — the rule `assertLocalOnly` enforces inside the
 *      compiler, widened from `https?` because a different scheme is no more local;
 *   2. a SCHEME-LESS reference whose first segment is one of our hosts spelled with a path after it,
 *      which rule 1 cannot see and which `new URL` refuses to parse at all.
 *
 * Hostnames are compared WHOLE. A host that merely contains one of ours — `api.figma.com.evil.test`
 * — is a different host, and saying otherwise is the substring mistake CodeQL alert 32 names.
 */
export function namesRemoteTarget(value: string): boolean {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) return true;
  const host = value.split("/")[0]!.split(":")[0]!.toLowerCase();
  return FIGMA_HOSTS.includes(host);
}

/** Every own enumerable string value of an operation, including a rejected one — reading a property
 *  is not the same as asking the object to serialise itself, so this is safe before validation. */
function stringValuesOf(op: unknown): string[] {
  if (op === null || typeof op !== "object") return typeof op === "string" ? [op] : [];
  const out: string[] = [];
  for (const value of Object.values(op as Record<string, unknown>)) {
    if (typeof value === "string") out.push(value);
  }
  return out;
}

/** Validates one operation against the schema. Returns its log line, or the reason it was refused. */
function validateOperation(op: unknown): { line: string } | { reason: string } {
  const keys = plainKeysOf(op);
  if (keys === null) return { reason: "not a plain operation object (a prototype, a symbol key or a non-enumerable property)" };
  const record = op as Record<string, unknown>;
  const name = record.op;
  if (typeof name !== "string") return { reason: 'missing a string "op"' };
  const schema = OPERATION_SCHEMA[name];
  if (!schema) return { reason: `unsupported operation ${JSON.stringify(name)}` };

  const fields: Record<string, FieldKind> = { ...schema.required, ...schema.optional };
  const accepted: Record<string, string | Record<string, number>> = {};
  for (const key of keys) {
    if (key === "op") continue;
    const kind = fields[key];
    if (!kind) return { reason: `${name} carries an unsupported field ${JSON.stringify(key)}` };
    const value = record[key];
    if (kind === "string") {
      if (typeof value !== "string") return { reason: `${name}.${key} must be a string` };
      accepted[key] = value;
      continue;
    }
    const layoutKeys = plainKeysOf(value);
    if (layoutKeys === null) return { reason: `${name}.${key} must be a plain object of numbers` };
    const layout: Record<string, number> = {};
    for (const entry of layoutKeys) {
      const n = (value as Record<string, unknown>)[entry];
      if (typeof n !== "number" || !Number.isFinite(n)) return { reason: `${name}.${key}.${entry} must be a finite number` };
      layout[entry] = n;
    }
    accepted[key] = layout;
  }
  for (const key of Object.keys(schema.required)) {
    if (!(key in accepted)) return { reason: `${name} is missing ${JSON.stringify(key)}` };
  }

  // Written from the fields already accepted, ALL keys sorted — `op` included — so the same document
  // always produces the same log and two logs can be diffed. Sorting the whole set also keeps an
  // accepted operation's line byte-identical to the parent's, so this correction changes what is
  // inspected and not what a reader is shown. Every value here is a string or a map of finite numbers.
  const sorted = [["op", name] as [string, unknown], ...Object.entries(accepted)]
    .sort(([a], [b]) => a.localeCompare(b));
  return { line: JSON.stringify(Object.fromEntries(sorted)) };
}

/**
 * Inspects what a compiler returned. `ops` that is not an array is zero operations, which fails the
 * stage rather than passing over nothing.
 */
export function inspectOperations(ops: unknown): InspectedOperations {
  const list = Array.isArray(ops) ? ops : [];
  const log: string[] = [];
  const issues: OperationIssue[] = [];
  let remote = 0;
  list.forEach((op, index) => {
    // Remote detection runs on every operation, accepted or refused: a prohibited remote attempt
    // must be reported even when its shape is also unsupported.
    if (stringValuesOf(op).some(namesRemoteTarget)) remote += 1;
    const verdict = validateOperation(op);
    if ("line" in verdict) {
      log.push(verdict.line);
      return;
    }
    issues.push({ index, reason: verdict.reason });
    log.push(`rejected operation ${index}: ${verdict.reason}`);
  });
  return { log, issues, remote };
}
