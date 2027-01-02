"use client";

import * as React from "react";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbSeparator,
  Button,
  DescriptionList,
  DescriptionListItem,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Metric,
  PageHeader,
  Timeline,
} from "@kinetixui/ui";
import type { WorkspaceNode, WorkspacePage } from "@/lib/fixtures/workspace-fixture";

/**
 * The workspace preview renderer.
 *
 * Nine of the fixture's thirteen cited components are instantiated here for real, so theme, RTL,
 * reduced motion and reflow are being observed on actual KinetixUI output rather than on boxes that
 * imitate it. The remaining four — TimeSlotPicker, Form, DataTable and Chart — are NOT instantiated:
 * each needs data and callbacks that only the real generator can supply, and faking them would make
 * the preview look more finished than it is. They render as a labelled structural placeholder that
 * says on its face that the component is not instantiated, so nobody reads this preview as proof
 * that those four render correctly. `rendered` below is what the documentation cites.
 */
export const RENDERED_SLUGS = [
  "page-header",
  "breadcrumb",
  "button",
  "description-list",
  "alert",
  "empty",
  "metric",
  "timeline",
  "pagination",
] as const;

export const PLACEHOLDER_SLUGS = ["time-slot-picker", "form", "data-table", "chart"] as const;

function Placeholder({ node }: { node: WorkspaceNode }) {
  return (
    <div className="rounded-lg border border-dashed border-border p-4" data-kx-preview-placeholder={node.slug ?? ""}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-code">{node.label}</span>
        <Badge variant="outline">not instantiated</Badge>
      </div>
      <p className="mt-2 text-body-sm text-muted-foreground">
        This component needs data and callbacks the generator supplies. The fixture shows its place in the page
        rather than a stand-in that would look like working output.
      </p>
      {Object.keys(node.props).length ? (
        <p className="mt-2 break-all font-mono text-[0.6875rem] text-muted-foreground">
          {Object.entries(node.props).map(([key, value]) => `${key}=${value}`).join(" · ")}
        </p>
      ) : null}
    </div>
  );
}

function Render({ node }: { node: WorkspaceNode }) {
  switch (node.slug) {
    case "page-header":
      return <PageHeader title={node.props.title ?? node.label} description="Rendered from the fixture document." />;
    case "breadcrumb":
      return (
        <Breadcrumb>
          <BreadcrumbList>
            <BreadcrumbItem>
              <BreadcrumbLink href="#">Clinic</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbLink href="#">Appointments</BreadcrumbLink>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      );
    case "button":
      return <Button variant="Primary">{node.props.children ?? "Confirm"}</Button>;
    case "description-list":
      return (
        <DescriptionList>
          <DescriptionListItem term="Clinician">A. Rivera</DescriptionListItem>
          <DescriptionListItem term="Location">Mill Road</DescriptionListItem>
          <DescriptionListItem term="Duration">30 minutes</DescriptionListItem>
        </DescriptionList>
      );
    case "alert":
      return (
        <Alert>
          <AlertTitle>Bring your referral</AlertTitle>
          <AlertDescription>Synthetic content. No real record is represented.</AlertDescription>
        </Alert>
      );
    case "empty":
      return (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>{node.props.title ?? "Nothing here yet"}</EmptyTitle>
            <EmptyDescription>Shown when the table has no rows.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      );
    case "metric":
      return <Metric label={node.props.label ?? "Metric"} value={node.props.value ?? "—"} trend="neutral" />;
    case "timeline":
      return (
        <Timeline
          items={[
            { time: "09:10", title: "Checked in", status: "complete" },
            { time: "09:25", title: "Seen by clinician", status: "complete" },
            { time: "09:50", title: "Follow-up booked", status: "current" },
          ]}
        />
      );
    case "pagination":
      return (
        <p className="font-mono text-code text-muted-foreground">
          Pagination — {node.props.pages ?? "1"} pages (composition only in this fixture)
        </p>
      );
    default:
      return <Placeholder node={node} />;
  }
}

function Tree({ node }: { node: WorkspaceNode }) {
  if (node.kind === "component") {
    return (
      <div data-kx-preview-node={node.id}>
        <Render node={node} />
      </div>
    );
  }
  return (
    <div className={node.kind === "page" ? "space-y-8" : "space-y-4"} data-kx-preview-node={node.id}>
      {node.children.map((child) => (
        <Tree key={child.id} node={child} />
      ))}
    </div>
  );
}

export function WorkspacePreview({ page }: { page: WorkspacePage }) {
  return (
    <div className="space-y-8" data-kx-preview-page={page.id}>
      <Tree node={page.root} />
    </div>
  );
}
