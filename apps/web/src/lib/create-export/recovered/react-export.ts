/**
 * react-export.ts — RECOVERED, not written here.
 *
 * Byte-recovered from PR #575 (`feat(create): functional local Studio editor and verified React
 * export`) at head `2e93a02d2dc9fac8bd379d0fd6de915caba9e92e`, path
 * `apps/web/src/lib/create-studio/export.ts`, blob `54c2916296f9dfad055499227bec4f561fcb8b3b`.
 *
 * FOUR lines differ from that blob, and no others:
 *   1. `./model` becomes `../../create-studio/model`.
 *   2. `./registry` becomes `../../create-studio/registry`.
 *      (The third relative import, `./presentation`, is unchanged: the recovered helper sits beside
 *      this file.)
 *   3. One added import of `../emitters`.
 *   4. The `default:` case consults that table before throwing.
 *
 * Deltas 3 and 4 are M5.53 Track B's extension point, and they are the whole of its presence here.
 * Six further component emitters belong to this milestone, not to #575, so they are written in
 * `emitters.ts` and reached through one lookup — rather than written into reviewed code, which is
 * how a recovered candidate quietly becomes a competing one. The switch's own eight cases, the
 * escaping, the page and theme assembly and the readme are untouched.
 *
 * It lives here rather than at its original path so that integrating #575 cannot conflict with it.
 * #575 owns `create-studio/export.ts`; this directory is new and #575 touches nothing in it.
 */
import { decodePreset } from "@kinetixui/create-preset";
import { resolveCreateTheme, exportCss } from "@kinetixui/create-theme";
import { assertDocument, type Document, type Node } from "../../create-studio/model";
import { adapterFor } from "../../create-studio/registry";
import { nodeStyle } from "./presentation";
import { EMITTERS } from "../emitters";
export type ReactExport = { source: string; theme: string; readme: string };
const expression = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
export function exportReact(doc: Document): ReactExport {
  assertDocument(doc);
  const imports = new Set<string>();
  const renderContent = (node: Node): string => {
    if (node.kind === "slot") return `<React.Fragment>${(node.children ?? []).map(render).join("\n")}</React.Fragment>`;
    const adapter = adapterFor(node.ref!);
    const p = { ...adapter.defaults, ...node.props };
    const style = `style={${expression(nodeStyle(node))}}`;
    const children = (node.children ?? []).map(render).join("\n");
    const requireImports = (...symbols: string[]) => symbols.forEach(symbol => imports.add(symbol));
    switch (node.ref) {
      case "layout:section": return `<section aria-label={${expression(p.name)}} ${style}>${children}</section>`;
      case "layout:stack": case "layout:grid": return `<div ${style}>${children}</div>`;
      case "component:Button": requireImports("Button"); return `<Button variant={${expression(p.variant)}} size={${expression(p.size)}} disabled={${expression(p.disabled)}} ${style}>{${expression(p.text)}}</Button>`;
      case "component:Badge": requireImports("Badge"); return `<Badge variant={${expression(p.variant)}} ${style}>{${expression(p.text)}}</Badge>`;
      case "component:Input": requireImports("Input", "Label"); return `<div ${style}><Label htmlFor={${expression(node.id)}}>{${expression(p.label)}}</Label><Input id={${expression(node.id)}} placeholder={${expression(p.placeholder)}} disabled={${expression(p.disabled)}} /></div>`;
      case "component:Card": requireImports("Card", "CardHeader", "CardTitle", "CardDescription", "CardContent"); return `<Card ${style}><CardHeader><CardTitle>{${expression(p.title)}}</CardTitle><CardDescription>{${expression(p.description)}}</CardDescription></CardHeader><CardContent>${children}</CardContent></Card>`;
      case "component:Tabs": requireImports("Tabs", "TabsList", "TabsTrigger", "TabsContent"); return `<Tabs defaultValue="first" ${style}><TabsList aria-label="Content views"><TabsTrigger value="first">{${expression(p.firstLabel)}}</TabsTrigger><TabsTrigger value="second">{${expression(p.secondLabel)}}</TabsTrigger></TabsList><TabsContent value="first">{${expression(p.firstContent)}}</TabsContent><TabsContent value="second">{${expression(p.secondContent)}}</TabsContent></Tabs>`;
      default: {
        const emit = EMITTERS[node.ref!];
        if (emit) return emit({ props: p, style, children, nodeId: node.id, expression, requireImports });
        throw new Error(`Cannot export ${node.id}: unsupported ${node.ref}`);
      }
    }
  };
  const render = (node: Node): string => node.kind === "slot" ? renderContent(node) : `<div style={{minWidth:0}}><div>${renderContent(node)}</div></div>`;
  const pages = doc.pages.map((page, i) => `export function Screen${i + 1}() { return (<div className="kinetix-product">\n${render(page.root)}\n</div>); }`);
  const decoded = decodePreset(doc.designSystem.preset);
  if (!decoded.ok) throw new Error("Preset cannot be exported");
  return {
    source: `"use client";\nimport * as React from "react";\n${imports.size ? `import { ${[...imports].sort().join(", ")} } from "@kinetixui/ui";` : ""}\nimport "./theme.css";\n\n${pages.join("\n\n")}\n\nexport default Screen1;\n`,
    theme: (exportCss(resolveCreateTheme(decoded.config)) || "/* Uses the shipped KinetixUI theme; import the token stylesheet. */\n") + "\n.kinetix-product { --font-sans: Inter, system-ui, sans-serif; font-family: var(--font-sans); }\n",
    readme: `# ${doc.name}\n\nGenerated from CreateProject v2. React only.\n\nUse @kinetixui/ui and @kinetixui/tokens with the repository Tailwind preset and content scan covering library dist. Import the token light/dark/extras styles before theme.css. This source contains Screen1…Screen${doc.pages.length}; wire them to your own router:\n${doc.pages.map((p,i) => `- Screen${i+1}: ${p.route}`).join("\n")}\n\nMotion references remain library-owned defaults; no custom motion is generated. This is source output, not a hosted build or five-platform parity claim. See docs/create/m1/EXPORT.md for the clean consumer fixture.\n`
  };
}
