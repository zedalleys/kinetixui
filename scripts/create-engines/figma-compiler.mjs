/**
 * figma-compiler.mjs — compiles a Create v1 document into Figma-shaped node operations, through an
 * adapter. The adapter shipped here is in-memory: it records operations and returns local handles.
 *
 * Nothing in this module can reach Figma. There is no HTTP client, no token, no file key — the
 * adapter interface is the only way out, and the one implemented here appends to an array. That is a
 * structural guarantee about this file, not a network sandbox: a different adapter could obviously
 * call a real API, which is why `assertLocalOnly` exists and why the compiler takes the adapter as an
 * argument rather than choosing one.
 *
 * The compile is a pure function of the document and the design tokens, so the same document always
 * produces the same operation log. That is what makes a Figma sync reviewable: a diff of two logs is
 * a diff of intent, not of traversal order.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, check, loadRegistries } from "./contracts.mjs";

/** Spacing tokens, read from the primitives the whole system uses. Never a second scale. */
export function loadSpacing(file = join(ROOT, "tokens/primitives/dimension.json")) {
  const raw = JSON.parse(readFileSync(file, "utf8"));
  return Object.fromEntries(Object.entries(raw.spacing).map(([k, v]) => [`spacing.${k}`, Number(v.$value)]));
}

/**
 * The adapter contract. Four operations are enough for a page tree: a frame, a text node, a parent
 * link and a name. Anything a real Figma adapter adds beyond these is its own business.
 */
export const ADAPTER_CONTRACT = {
  createFrame: "({ name, layout }) => handle",
  createText: "({ characters, role }) => handle",
  appendChild: "(parent, child) => void",
  finish: "() => { ops, roots }",
};

export function inMemoryAdapter() {
  let n = 0;
  const ops = [];
  const handle = (kind, spec) => {
    const h = { id: `fig_${(n += 1)}`, kind };
    ops.push({ op: `create${kind[0].toUpperCase()}${kind.slice(1)}`, handle: h.id, ...spec });
    return h;
  };
  return {
    local: true,
    createFrame: (spec) => handle("frame", spec),
    createText: (spec) => handle("text", spec),
    appendChild(parent, child) {
      ops.push({ op: "appendChild", parent: parent.id, child: child.id });
    },
    finish: () => ({ ops: [...ops], count: ops.length }),
  };
}

/**
 * Every operation targets a handle this adapter minted, and no operation carries a URL or a file
 * key. A guard over the log, so a caller can state "nothing left this process" from the record
 * rather than from the absence of an import.
 */
export function assertLocalOnly({ ops }) {
  const minted = new Set(ops.filter((o) => o.handle).map((o) => o.handle));
  for (const op of ops) {
    for (const [key, value] of Object.entries(op)) {
      if (typeof value === "string" && /^https?:\/\//.test(value)) {
        throw new Error(`figma-compiler: operation ${op.op} carries a URL in "${key}" — this adapter is local only`);
      }
    }
    for (const key of ["parent", "child"]) {
      if (op[key] && !minted.has(op[key])) throw new Error(`figma-compiler: ${op.op} references a handle this adapter did not mint (${op[key]})`);
    }
  }
  return true;
}

const frameNameFor = (node) => {
  if (node.kind === "slot") return `slot:${node.name}`;
  return node.ref;
};

/**
 * Resolve a prop value that names a spacing token. A value that looks like a token but is not one is
 * an error: silently passing `spacing.99` through as a string would produce a frame with no gap and
 * no complaint, which is the failure mode a design-token system exists to remove.
 */
function resolveSpacing(value, spacing) {
  if (typeof value !== "string" || !value.startsWith("spacing.")) return undefined;
  if (!(value in spacing)) throw new Error(`figma-compiler: unknown spacing token ${JSON.stringify(value)}`);
  return spacing[value];
}

/**
 * @param {object} doc      a Create v1 document
 * @param {object} options
 * @param {object} options.adapter  defaults to a fresh in-memory adapter
 * @returns {{ ops: object[], pages: object[], adapter: object }}
 */
export function compile(doc, { adapter = inMemoryAdapter(), spacing = loadSpacing(), registries = loadRegistries(), validate = true } = {}) {
  if (validate) {
    const verdict = check(doc, { registries });
    if (!verdict.ok) {
      const codes = verdict.errors.map((e) => e.code ?? e.message ?? String(e)).join(", ");
      throw new Error(`figma-compiler: refusing to compile a document the canonical validator rejects (${codes})`);
    }
  }

  const pages = [];
  const walk = (node, parent) => {
    if (!node || typeof node !== "object") throw new Error("figma-compiler: a node must be an object");
    if (!["slot", "block", "component"].includes(node.kind)) {
      throw new Error(`figma-compiler: unsupported node kind ${JSON.stringify(node.kind)} — v1 has slot, block and component`);
    }
    const layout = {};
    for (const [key, value] of Object.entries(node.props ?? {})) {
      const resolved = resolveSpacing(value, spacing);
      if (resolved !== undefined) layout[key] = resolved;
    }
    const frame = adapter.createFrame({
      name: frameNameFor(node),
      nodeId: node.id,
      ...(Object.keys(layout).length ? { layout } : {}),
    });
    if (parent) adapter.appendChild(parent, frame);
    // A caption is the one prop that becomes visible text rather than layout. Anything else stays
    // data: inventing a text node for every string prop would put props the renderer owns into the
    // Figma file, where they would then be edited and silently disagree with the document.
    const caption = node.props?.caption;
    if (typeof caption === "string" && caption.trim()) {
      adapter.appendChild(frame, adapter.createText({ characters: caption, role: "caption", nodeId: node.id }));
    }
    for (const child of node.children ?? []) walk(child, frame);
    return frame;
  };

  for (const page of doc.pages ?? []) {
    const pageFrame = adapter.createFrame({ name: page.name, route: page.route, pageId: page.id });
    walk(page.root, pageFrame);
    pages.push({ pageId: page.id, handle: pageFrame.id });
  }

  const finished = adapter.finish();
  assertLocalOnly(finished);
  return { ...finished, pages, adapter };
}
