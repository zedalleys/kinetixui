import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { GenerateWorkspace } from "@/components/create/generate/generate-workspace";

/**
 * /create/generate — the development-only preview of the generation workflow.
 *
 * Not a product route. The gate is the same pair `api/create-generate` requires, so in any build
 * that is not an explicitly enabled local development server this route is a 404 and the page
 * component is never rendered. It is deliberately absent from the route table, which is what keeps
 * it out of `sitemap.ts`, out of the search index and out of `routeMetadata` — so this file carries
 * its own `noindex` metadata rather than borrowing a product route's.
 *
 * The frozen Create Studio editor routes are not touched by any of this, and nothing here is a
 * second visual editor: the preview draws the document and has no way to change it.
 */
export const metadata: Metadata = {
  title: "Generation preview (development only)",
  robots: { index: false, follow: false },
};

const enabled = () => process.env.NODE_ENV === "development" && process.env.KINETIX_CREATE_DEV === "1";

export default function GeneratePage() {
  if (!enabled()) notFound();
  return <GenerateWorkspace />;
}
