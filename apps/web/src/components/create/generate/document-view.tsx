"use client";

import * as React from "react";
import {
  Alert, AlertDescription, AlertTitle,
  AmountDisplay,
  Avatar, AvatarFallback, AvatarImage,
  Badge,
  Button,
  Card, CardContent, CardDescription, CardHeader, CardTitle,
  DescriptionList, DescriptionListItem,
  Input,
  Label,
  Metric,
  PriceBreakdown, PriceBreakdownLine, PriceBreakdownTotal,
  Progress,
  ReferenceCode,
  ResultState,
  Switch,
  Tabs, TabsContent, TabsList, TabsTrigger,
} from "@kinetixui/ui";
import { EXPORTABLE_REFS } from "@/lib/create-export/adapter";

/**
 * document-view.tsx — the generated application, rendered from the VALIDATED DOCUMENT.
 *
 * A7 asks for a rendered application preview and A8 forbids executing generated JavaScript, so this
 * renders the document that passed validation, using the same installed `@kinetixui/ui` components
 * the exported source imports. It does not evaluate the exported source, and the panel above it says
 * which of the two a reader is looking at. The exported source is shown as source.
 *
 * A second surface that lists refs is a second surface that can drift from the capability contract —
 * which is the whole failure M5.54 A3 exists to end. So this one does not get to be a quiet
 * exception: `generate.test.tsx` asserts that `RENDERERS` covers exactly the contract's exportable
 * refs, and a component added to the contract without a renderer fails that test rather than
 * silently rendering as nothing here.
 *
 * It is a preview, not an editor: nothing here is draggable, selectable or editable, and no control
 * carries a handler. A Switch is rendered read-only for the same reason the exporter emits it that
 * way — `checked` without `onCheckedChange` is honest about an export that carries no state.
 */

type Node = { id: string; kind?: string; ref?: string; name?: string; props?: Record<string, unknown>; children?: Node[] };

const str = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback);
const num = (value: unknown, fallback = 0) => (typeof value === "number" && Number.isFinite(value) ? value : fallback);

type Renderer = (node: Node, children: React.ReactNode) => React.ReactElement;

/** One renderer per exportable ref. Keyed by ref, so the contract's test can compare key sets. */
const RENDERERS: Record<string, Renderer> = {
  "component:Alert": ({ props }) => (
    <Alert variant={str(props?.variant, "default") as never}>
      <AlertTitle>{str(props?.title)}</AlertTitle>
      {str(props?.description) ? <AlertDescription>{str(props?.description)}</AlertDescription> : null}
    </Alert>
  ),
  "component:AmountDisplay": ({ props }) => (
    <AmountDisplay
      value={str(props?.value)}
      currency={str(props?.currency) || undefined}
      currencyPosition={str(props?.currencyPosition, "before") as never}
      sign={str(props?.sign, "none") === "none" ? undefined : (str(props?.sign) as never)}
      tone={str(props?.tone, "default") as never}
      size={str(props?.size, "md") as never}
      accessibleLabel={str(props?.accessibleLabel) || undefined}
    />
  ),
  "component:Avatar": ({ props }) => (
    <Avatar>
      {str(props?.src) ? <AvatarImage src={str(props?.src)} alt={str(props?.alt)} /> : null}
      <AvatarFallback>{str(props?.fallback)}</AvatarFallback>
    </Avatar>
  ),
  "component:Badge": ({ props }) => <Badge variant={str(props?.variant, "default") as never}>{str(props?.text)}</Badge>,
  "component:Button": ({ props }) => (
    // No handler, like the export. `type="button"` so a preview inside a form cannot submit it.
    <Button type="button" variant={str(props?.variant, "Primary") as never} size={str(props?.size, "md") as never} disabled={props?.disabled === true}>
      {str(props?.text)}
    </Button>
  ),
  "component:Card": ({ props }, children) => (
    <Card>
      <CardHeader>
        <CardTitle>{str(props?.title)}</CardTitle>
        {str(props?.description) ? <CardDescription>{str(props?.description)}</CardDescription> : null}
      </CardHeader>
      {children ? <CardContent>{children}</CardContent> : null}
    </Card>
  ),
  // `layout` belongs to the ITEM, not the list — the emitter puts it on each DescriptionListItem,
  // and copying that here is what keeps the preview and the exported source the same shape.
  "component:DescriptionList": ({ props }) => (
    <DescriptionList>
      <DescriptionListItem term={str(props?.firstTerm)} layout={str(props?.layout, "row") as never}>
        {str(props?.firstDetail)}
      </DescriptionListItem>
      {str(props?.secondTerm) ? (
        <DescriptionListItem term={str(props?.secondTerm)} layout={str(props?.layout, "row") as never}>
          {str(props?.secondDetail)}
        </DescriptionListItem>
      ) : null}
    </DescriptionList>
  ),
  "component:Input": ({ props, id }) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`preview-${id}`}>{str(props?.label)}</Label>
      <Input id={`preview-${id}`} placeholder={str(props?.placeholder)} disabled={props?.disabled === true} readOnly />
    </div>
  ),
  "component:Metric": ({ props }) => (
    <Metric
      label={str(props?.label)}
      value={str(props?.value)}
      trend={str(props?.trend, "none") === "none" ? undefined : (str(props?.trend) as never)}
      change={str(props?.trend, "none") === "none" ? undefined : str(props?.change) || undefined}
    />
  ),
  // The same composition the emitter writes, so the preview and the exported source agree: two
  // optional lines and a total, and the second line only when it has a label.
  "component:PriceBreakdown": ({ props }) => (
    <PriceBreakdown>
      <PriceBreakdownLine label={str(props?.firstLabel)} value={str(props?.firstValue)} />
      {str(props?.secondLabel)
        ? <PriceBreakdownLine label={str(props?.secondLabel)} value={str(props?.secondValue)} kind={str(props?.secondKind, "charge") as never} />
        : null}
      <PriceBreakdownTotal label={str(props?.totalLabel)} value={str(props?.totalValue)} />
    </PriceBreakdown>
  ),
  "component:Progress": ({ props }) => (
    <Progress aria-label={str(props?.label)} value={num(props?.value)} max={num(props?.max, 100)} />
  ),
  "component:ReferenceCode": ({ props }) => (
    <ReferenceCode label={str(props?.label)} value={str(props?.value)} size={str(props?.size, "md") as never} copyable={props?.copyable === true} />
  ),
  "component:ResultState": ({ props }) => (
    <ResultState
      status={str(props?.status, "success") as never}
      title={str(props?.title)}
      description={str(props?.description) || undefined}
      statusLabel={str(props?.statusLabel) || undefined}
      align={str(props?.align, "center") as never}
    />
  ),
  "component:Switch": ({ props, id }) => (
    // Read-only on purpose: the export carries no handler, so a preview that moved would be a lie
    // about the generated application.
    <Switch id={`preview-${id}`} aria-label={str(props?.label)} checked={props?.checked === true} disabled={props?.disabled === true} aria-readonly />
  ),
  "component:Tabs": ({ props, id }) => (
    <Tabs defaultValue={`${id}-first`}>
      <TabsList>
        <TabsTrigger value={`${id}-first`}>{str(props?.firstLabel)}</TabsTrigger>
        <TabsTrigger value={`${id}-second`}>{str(props?.secondLabel)}</TabsTrigger>
      </TabsList>
      <TabsContent value={`${id}-first`}>{str(props?.firstContent)}</TabsContent>
      <TabsContent value={`${id}-second`}>{str(props?.secondContent)}</TabsContent>
    </Tabs>
  ),
  "layout:section": ({ props }, children) => (
    <section aria-label={str(props?.name)} className="grid gap-4">{children}</section>
  ),
  "layout:stack": (_node, children) => <div className="grid gap-4">{children}</div>,
  "layout:grid": (_node, children) => <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>,
};

/** Exported for the drift test, which compares this against the contract rather than trusting it. */
export const RENDERED_REFS = Object.keys(RENDERERS).sort();

function RenderNode({ node }: { node: Node }) {
  const children = (node.children ?? []).map((child) => <RenderNode key={child.id} node={child} />);
  if (node.kind === "slot" || !node.ref) return <div className="grid gap-4">{children}</div>;
  const render = RENDERERS[node.ref];
  if (!render) {
    // Named, not skipped. A node this preview cannot draw is a gap a reader must be able to see,
    // and the drift test means it can only ever appear between a contract change and this file.
    return (
      // Prose, not `role="note"`: that role appears nowhere else in this project, and this notice
      // is static rather than an update worth announcing.
      <p className="rounded-lg border border-border bg-muted/20 p-3 font-mono text-xs text-muted-foreground">
        {node.ref} — this preview has no renderer for it, so nothing is drawn in its place.
      </p>
    );
  }
  return render(node, children.length ? children : null);
}

export function DocumentView({ document: doc }: { document: unknown }) {
  const pages = (doc as { pages?: { id: string; name: string; route: string; root: Node }[] })?.pages ?? [];
  if (pages.length === 0) {
    // The library has a component for exactly this, and this file already imports it.
    return (
      <div className="rounded-lg border border-border bg-muted/20 p-4">
        <ResultState status="info" title="No page to render" description="This run produced no page, so there is nothing to draw. The sections above say why." />
      </div>
    );
  }
  return (
    <div className="grid gap-8">
      {pages.map((page) => (
        <section key={page.id} aria-label={`${page.name} page`} className="grid gap-3">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h3 className="text-body-sm font-medium text-foreground">{page.name}</h3>
            <span className="font-mono text-label-md text-muted-foreground">{page.route}</span>
          </div>
          <div className="grid gap-4 rounded-lg border border-border bg-background p-4">
            <RenderNode node={page.root} />
          </div>
        </section>
      ))}
    </div>
  );
}

/** The refs the contract says are exportable, for the test that keeps the two in step. */
export const CONTRACT_REFS = [...EXPORTABLE_REFS].sort();
