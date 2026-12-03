import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@kinetixui/ui";
import { FIXTURE_ROBOTS, fixturesEnabled } from "@/lib/fixtures/dev-gate";
import { FIXTURES } from "@/lib/fixtures/fixtures-index";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Development fixtures — KinetixUI",
  robots: FIXTURE_ROBOTS,
};

/**
 * The index of the development-only UX fixtures.
 *
 * These are surfaces built to evaluate and demonstrate the design system, not product pages. Each one
 * says what it is and what it is not; none of them is reachable outside a local development server
 * started with `KINETIX_FIXTURES=1`.
 */

export default async function FixturesIndexPage() {
  if (!(await fixturesEnabled())) notFound();

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-14 sm:px-6">
      <Badge variant="outline">Development only</Badge>
      <h1 className="mt-4 font-display text-display-md text-foreground">UX fixtures</h1>
      <p className="mt-3 max-w-2xl text-body-lg text-muted-foreground">
        Surfaces for evaluating the design system. They hold synthetic data, they make no product claim,
        and they are not part of the published site: the route is absent from the site&rsquo;s route table,
        every page is <code>noindex</code>, and the gate needs a local server, an explicit environment
        variable and a loopback host all at once.
      </p>

      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {FIXTURES.map((fixture) => (
          <Card key={fixture.href}>
            <CardHeader>
              <CardTitle>
                <Link href={fixture.href} className="underline-offset-4 hover:underline">
                  {fixture.title}
                </Link>
              </CardTitle>
              <CardDescription>{fixture.description}</CardDescription>
            </CardHeader>
            <CardContent />
          </Card>
        ))}
      </div>
    </div>
  );
}
