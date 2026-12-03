import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FIXTURE_ROBOTS, fixturesEnabled } from "@/lib/fixtures/dev-gate";
import { PLAYGROUND_ENTRIES } from "@/lib/fixtures/playground-catalogue";
import { readVariantGroups } from "@/lib/fixtures/variant-source";
import type { VariantGroupsBySlug } from "@/lib/fixtures/playground-types";
import { PlaygroundShell } from "@/components/fixtures/playground-shell";

/**
 * `force-dynamic` is load-bearing, not a default. `next build` prerenders every other route in this app
 * to HTML on disk, and `scripts/check-seo.mjs` reads that inventory: a prerendered fixture would enter
 * it as a page with no sitemap entry, no inbound link and a title nobody reviewed. A dynamic route
 * produces no HTML to read, so the inventory never sees it.
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Component playground — KinetixUI development fixture",
  robots: FIXTURE_ROBOTS,
};

export default async function PlaygroundPage() {
  if (!(await fixturesEnabled())) notFound();

  // Read each catalogue entry's variants once, on the server, from the component's own source.
  const sources = [...new Set(PLAYGROUND_ENTRIES.map((entry) => entry.variantSource ?? entry.slug))];
  const groups: VariantGroupsBySlug = {};
  await Promise.all(
    sources.map(async (source) => {
      groups[source] = await readVariantGroups(source);
    }),
  );

  return <PlaygroundShell variantGroups={groups} />;
}
