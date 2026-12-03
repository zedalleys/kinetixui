"use client";

import * as React from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CodeBlock,
  DescriptionList,
  DescriptionListItem,
  Inform,
  Label,
  SegmentedControl,
  SegmentedControlItem,
  Separator,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TreeItem,
  TreeView,
} from "@kinetixui/ui";
import {
  WORKSPACE_FIXTURE,
  nodesOf,
  type WorkspaceNode,
} from "@/lib/fixtures/workspace-fixture";
import { PLACEHOLDER_SLUGS, RENDERED_SLUGS } from "./workspace-preview";

/**
 * The generated-application workspace, as an isolated development fixture.
 *
 * The preview is an `<iframe>` of a route in this same app, for the reason Track B measured: an inline
 * preview inherits the page's `.dark` class and reads the page's width in every media query, so its
 * theme and viewport controls can only ever be approximations. In a separate document both are real —
 * the frame's own `<html>` carries the theme and the frame's width is what `sm:` and `md:` read.
 *
 * The document being inspected is synthetic and says so. No generator, exporter or schema is called.
 */

const VIEWPORTS = [
  { id: "320", label: "320", width: 320 },
  { id: "390", label: "390", width: 390 },
  { id: "768", label: "768", width: 768 },
  { id: "1024", label: "1024", width: 1024 },
  { id: "fill", label: "Fill", width: null },
] as const;

function useReducedMotion() {
  return React.useSyncExternalStore(
    (notify) => {
      if (typeof window === "undefined") return () => {};
      const query = window.matchMedia("(prefers-reduced-motion: reduce)");
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () =>
      typeof window === "undefined"
        ? false
        : window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
}

function treeOf(node: WorkspaceNode): React.ReactNode {
  return (
    <TreeItem
      key={node.id}
      value={node.id}
      label={`${node.label}${node.slug ? "" : ` · ${node.kind}`}`}
    >
      {node.children.map(treeOf)}
    </TreeItem>
  );
}

export function WorkspaceShell() {
  const document_ = WORKSPACE_FIXTURE;
  const [pageId, setPageId] = React.useState(document_.pages[0].id);
  const [selected, setSelected] = React.useState<string>(
    document_.pages[0].root.id,
  );
  const [theme, setTheme] = React.useState<"light" | "dark">("light");
  const [dir, setDir] = React.useState<"ltr" | "rtl">("ltr");
  const [viewport, setViewport] =
    React.useState<(typeof VIEWPORTS)[number]["id"]>("fill");
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const reduced = useReducedMotion();

  const page =
    document_.pages.find((entry) => entry.id === pageId) ?? document_.pages[0];
  const nodes = React.useMemo(() => nodesOf(document_), [document_]);
  const node = nodes.find((entry) => entry.id === selected) ?? page.root;
  const findings = document_.findings.filter(
    (finding) => finding.node === node.id,
  );
  const chosen =
    VIEWPORTS.find((entry) => entry.id === viewport) ?? VIEWPORTS[4];

  // The frame's src is the only delivery mechanism. A postMessage channel was tried in Track B and
  // lost the hydration race in both directions; a reactive src cannot.
  const src = `/fixtures/create-studio/preview?page=${encodeURIComponent(page.id)}&theme=${theme}&dir=${dir}`;

  return (
    <div
      className="space-y-6"
      data-kx-workspace-ready={mounted ? "" : undefined}
    >
      <Inform variant="warning">
        A synthetic application, not generated output. {RENDERED_SLUGS.length}{" "}
        of the {RENDERED_SLUGS.length + PLACEHOLDER_SLUGS.length} cited
        components are instantiated for real in the preview;{" "}
        {PLACEHOLDER_SLUGS.join(", ")} are shown as labelled placeholders
        because they need data only the generator can supply.
      </Inform>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)_minmax(0,20rem)]">
        <Card className="h-fit">
          <CardHeader>
            <h2 className="font-display text-title-sm font-semibold leading-none tracking-tight">
              Pages
            </h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              {document_.pages.map((entry) => (
                <Button
                  key={entry.id}
                  variant={entry.id === pageId ? "Primary" : "Ghost"}
                  className="w-full justify-start"
                  onClick={() => {
                    setPageId(entry.id);
                    setSelected(entry.root.id);
                  }}
                >
                  <span className="truncate">
                    {entry.title}{" "}
                    <span className="font-mono text-code">{entry.route}</span>
                  </span>
                </Button>
              ))}
            </div>
            <Separator />
            <div>
              <p className="text-label-md uppercase tracking-[0.08em] text-muted-foreground">
                Hierarchy
              </p>
              <TreeView
                className="mt-2"
                defaultExpanded={nodes
                  .filter((entry) => entry.kind !== "component")
                  .map((entry) => entry.id)}
                selected={selected}
                onSelectedChange={setSelected}
              >
                {treeOf(page.root)}
              </TreeView>
            </div>
          </CardContent>
        </Card>

        <div className="min-w-0 space-y-4">
          <Card>
            <CardContent className="flex flex-wrap items-end gap-4 pt-6">
              <div className="space-y-1.5">
                <Label>Theme</Label>
                <SegmentedControl
                  value={theme}
                  onValueChange={(value) => setTheme(value as "light" | "dark")}
                >
                  <SegmentedControlItem value="light">
                    Light
                  </SegmentedControlItem>
                  <SegmentedControlItem value="dark">Dark</SegmentedControlItem>
                </SegmentedControl>
              </div>
              <div className="space-y-1.5">
                <Label>Direction</Label>
                <SegmentedControl
                  value={dir}
                  onValueChange={(value) => setDir(value as "ltr" | "rtl")}
                >
                  <SegmentedControlItem value="ltr">LTR</SegmentedControlItem>
                  <SegmentedControlItem value="rtl">RTL</SegmentedControlItem>
                </SegmentedControl>
              </div>
              <div className="space-y-1.5">
                <Label>Viewport</Label>
                <SegmentedControl
                  value={viewport}
                  onValueChange={(value) =>
                    setViewport(value as typeof viewport)
                  }
                >
                  {VIEWPORTS.map((entry) => (
                    <SegmentedControlItem key={entry.id} value={entry.id}>
                      {entry.label}
                    </SegmentedControlItem>
                  ))}
                </SegmentedControl>
              </div>
              <p className="font-mono text-code text-muted-foreground">
                reduced motion: {reduced ? "on" : "off"} (read from this
                browser)
              </p>
            </CardContent>
          </Card>

          {/* Not clamped. A `max-width: 100%` here made the 1024 setting silently render 980px while
              the readout still said 1024 — the defect Track B measured. It scrolls instead. */}
          <div className="overflow-x-auto rounded-xl border border-border bg-muted/20 p-3">
            <iframe
              key={src}
              src={src}
              title={`Preview of ${page.title}`}
              // An `iframe` is a tab stop, and its static border is not a focus indicator: with focus
              // on it, 0 of 10,000 pixels changed. The ring is what a keyboard user sees.
              className="h-[42rem] w-full rounded-lg border border-border bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              style={chosen.width ? { width: chosen.width } : undefined}
              data-kx-workspace-frame
            />
          </div>
          <p className="font-mono text-code text-muted-foreground">
            {chosen.width ? `${chosen.width}px viewport` : "fills the panel"} ·
            theme {theme} · dir {dir}
          </p>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <h2 className="font-display text-title-sm font-semibold leading-none tracking-tight">
              Inspector
            </h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-code">{node.label}</span>
              <Badge variant={node.slug ? "default" : "outline"}>
                {node.kind}
              </Badge>
            </div>
            <DescriptionList>
              <DescriptionListItem term="Node">{node.id}</DescriptionListItem>
              <DescriptionListItem term="Catalogue slug">
                {node.slug ?? "none — composition"}
              </DescriptionListItem>
              <DescriptionListItem term="Children">
                {String(node.children.length)}
              </DescriptionListItem>
              <DescriptionListItem term="In preview">
                {node.slug == null
                  ? "composition"
                  : (RENDERED_SLUGS as readonly string[]).includes(node.slug)
                    ? "instantiated"
                    : "placeholder"}
              </DescriptionListItem>
            </DescriptionList>
            {Object.keys(node.props).length ? (
              <div>
                <p className="text-label-md uppercase tracking-[0.08em] text-muted-foreground">
                  Props
                </p>
                <ul className="mt-1 space-y-1">
                  {Object.entries(node.props).map(([key, value]) => (
                    <li
                      key={key}
                      className="break-all font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      {key} = {value}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {findings.length ? (
              <div className="space-y-2">
                <p className="text-label-md uppercase tracking-[0.08em] text-destructive">
                  Findings on this node ({findings.length})
                </p>
                {findings.map((finding) => (
                  <div
                    key={finding.id}
                    className="rounded-lg border border-destructive/40 p-3"
                  >
                    <p className="font-medium">{finding.title}</p>
                    <p className="mt-1 text-body-sm text-muted-foreground">
                      {finding.detail}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-body-sm text-muted-foreground">
                No finding is attached to this node.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="findings">
        <TabsList>
          <TabsTrigger value="findings">
            Quality ({document_.findings.length})
          </TabsTrigger>
          <TabsTrigger value="source">React source</TabsTrigger>
          <TabsTrigger value="figma">Figma spec</TabsTrigger>
          <TabsTrigger value="export">Export eligibility</TabsTrigger>
        </TabsList>

        <TabsContent value="findings" className="space-y-3">
          {document_.findings.map((finding) => (
            <div
              key={finding.id}
              className={`rounded-lg border p-4 ${finding.severity === "blocking" ? "border-destructive/40" : "border-border/60"}`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant={
                    finding.severity === "blocking" ? "destructive" : "outline"
                  }
                >
                  {finding.severity}
                </Badge>
                <p className="font-medium">{finding.title}</p>
              </div>
              <p className="mt-2 max-w-3xl text-body-sm text-muted-foreground">
                {finding.detail}
              </p>
              <Button
                variant="Ghost"
                className="mt-2 px-0"
                onClick={() => setSelected(finding.node)}
              >
                Select {finding.node}
              </Button>
            </div>
          ))}
        </TabsContent>

        <TabsContent value="source">
          <CodeBlock
            language="tsx"
            filename={`app${page.route}/page.tsx`}
            code={sourceOf(page.root, page.route)}
          />
          <p className="mt-2 text-body-sm text-muted-foreground">
            Printed from the fixture document by this fixture, not produced by
            the exporter. It shows the shape a reader would be handed; it is not
            the exporter&rsquo;s output and is not claimed to compile.
          </p>
        </TabsContent>

        <TabsContent value="figma">
          <CodeBlock
            language="json"
            filename={`${page.id}.figma.json`}
            code={figmaSpecOf(page.root, page.title)}
          />
          <p className="mt-2 text-body-sm text-muted-foreground">
            A local description of the same hierarchy. Nothing is written to
            Figma: the brief forbids live Figma writes and no Figma API is
            called.
          </p>
        </TabsContent>

        <TabsContent value="export" className="space-y-3">
          {document_.exports.map((target) => (
            <div
              key={target.id}
              className="flex flex-wrap items-start gap-3 rounded-lg border border-border/60 p-4"
            >
              <Badge variant={target.eligible ? "default" : "destructive"}>
                {target.eligible ? "eligible" : "not eligible"}
              </Badge>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{target.label}</p>
                {target.reason ? (
                  <p className="mt-1 text-body-sm text-muted-foreground">
                    {target.reason}
                  </p>
                ) : null}
              </div>
            </div>
          ))}
          <p className="text-body-sm text-muted-foreground">
            Eligibility is a statement about this document, not an offer:
            nothing here exports, publishes or deploys.
          </p>
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** Prints the hierarchy as JSX. One function, so the printed source cannot drift from the tree. */
function sourceOf(root: WorkspaceNode, route: string): string {
  const print = (node: WorkspaceNode, depth: number): string[] => {
    const pad = "  ".repeat(depth);
    if (node.kind === "component") {
      const props = Object.entries(node.props)
        .filter(([key]) => key !== "children")
        .map(([key, value]) => ` ${key}="${value}"`)
        .join("");
      const children = node.props.children;
      return children
        ? [`${pad}<${node.label}${props}>${children}</${node.label}>`]
        : [`${pad}<${node.label}${props} />`];
    }
    const tag = node.kind === "page" ? "main" : "section";
    return [
      `${pad}<${tag}>`,
      ...node.children.flatMap((child) => print(child, depth + 1)),
      `${pad}</${tag}>`,
    ];
  };
  return [
    `// ${route}`,
    "export default function Page() {",
    "  return (",
    ...print(root, 2),
    "  );",
    "}",
  ].join("\n");
}

function figmaSpecOf(root: WorkspaceNode, title: string): string {
  const frame = (node: WorkspaceNode): unknown => ({
    name: node.label,
    type: node.kind === "component" ? "INSTANCE" : "FRAME",
    component: node.slug,
    properties: node.props,
    children: node.children.map(frame),
  });
  return JSON.stringify({ name: title, document: frame(root) }, null, 2);
}
