import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FIXTURE_ROBOTS, fixturesEnabled } from "@/lib/fixtures/dev-gate";
import { decodeState } from "@/lib/fixtures/playground-state";
import { ENTRY_BY_SLUG, DEFAULT_SLUG } from "@/lib/fixtures/playground-catalogue";
import { PlaygroundStage } from "@/components/fixtures/playground-stage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Playground stage — KinetixUI development fixture",
  robots: FIXTURE_ROBOTS,
};

/**
 * The document the playground frames. Reachable on its own, which is the point of carrying the state in
 * the query: a stage URL is a shareable description of one specimen in one environment.
 */
export default async function StagePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await fixturesEnabled())) notFound();
  const query = await searchParams;
  const one = (key: string) => (Array.isArray(query[key]) ? query[key]?.[0] : query[key]) as string | undefined;

  const requested = one("slug") ?? DEFAULT_SLUG;
  const slug = ENTRY_BY_SLUG.has(requested) ? requested : DEFAULT_SLUG;

  return (
    <PlaygroundStage
      slug={slug}
      theme={one("theme") === "dark" ? "dark" : "light"}
      direction={one("dir") === "rtl" ? "rtl" : "ltr"}
      state={decodeState(one("state"))}
    />
  );
}
