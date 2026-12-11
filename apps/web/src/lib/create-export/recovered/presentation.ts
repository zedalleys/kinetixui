/**
 * presentation.ts — RECOVERED, not written here.
 *
 * Byte-recovered from PR #575 at head `2e93a02d2dc9fac8bd379d0fd6de915caba9e92e`, path
 * `apps/web/src/lib/create-studio/presentation.ts`, blob `1528d0d424bdd62f18a04dbbdd1a90f188ffe734`.
 * Two lines differ: the `./registry` and `./model` import specifiers, rewritten for this
 * directory. See `react-export.ts` for why the copy sits here.
 */
import { SPACING, adapterFor } from "../../create-studio/registry";
import type { Node } from "../../create-studio/model";
/** Shared, data-only style lowering used by the React renderer and compiler. */
export function nodeStyle(node: Node): Record<string, string | number> {
  const props = { ...adapterFor(node.ref!).defaults, ...node.props };
  const style: Record<string, string | number> = { minWidth: 0 };
  if (node.kind === "layout") {
    Object.assign(style, { display: node.ref === "layout:grid" ? "grid" : "flex", gap: SPACING[String(props.gap)], padding: SPACING[String(props.padding)] });
    if (node.ref === "layout:grid") style.gridTemplateColumns = `repeat(${props.columns}, minmax(0, 1fr))`;
    else { style.flexDirection = String(props.axis ?? "column"); style.alignItems = String(props.align ?? "stretch"); }
    if (node.ref === "layout:section") { style.width = Number(props.width); style.maxWidth = "100%"; style.minHeight = "22rem"; style.backgroundColor = "hsl(var(--card))"; style.color = "hsl(var(--card-foreground))"; }
  }
  for (const [property, ref] of Object.entries(node.tokenBindings ?? {})) {
    const variable = ref.slice("color.".length);
    style[property === "background" ? "backgroundColor" : "color"] = `hsl(var(--${variable}))`;
  }
  return style;
}
