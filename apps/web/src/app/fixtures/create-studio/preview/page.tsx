import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WorkspaceFrame } from "@/components/fixtures/workspace-frame";
import { WORKSPACE_FIXTURE } from "@/lib/fixtures/workspace-fixture";
import { FIXTURE_ROBOTS, fixturesEnabled } from "@/lib/fixtures/dev-gate";

/**
 * The document inside the workspace preview's iframe.
 *
 * A separate route, not an inline panel, because that is the only way the theme and the viewport are
 * real: this document's own `<html>` carries the theme class and its own width is what every media
 * query reads. Measured in Track B, not assumed.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Workspace preview (fixture)", robots: FIXTURE_ROBOTS };

export default async function WorkspacePreviewPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await fixturesEnabled())) notFound();
  const query = await searchParams;
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  const page = WORKSPACE_FIXTURE.pages.find((entry) => entry.id === one(query.page)) ?? WORKSPACE_FIXTURE.pages[0];
  const theme = one(query.theme) === "dark" ? "dark" : "light";
  const dir = one(query.dir) === "rtl" ? "rtl" : "ltr";
  return <WorkspaceFrame page={page} theme={theme} dir={dir} />;
}
