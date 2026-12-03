import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HealthcareDemonstration } from "@/components/fixtures/healthcare-demonstration";
import { FIXTURE_ROBOTS, fixturesEnabled } from "@/lib/fixtures/dev-gate";

/**
 * A healthcare appointment and monitoring demonstration, development only.
 *
 * Composed entirely from existing catalogue identities over synthetic data. It introduces no public
 * component or block identity and is not a completed business application — the header below says
 * both, because a demonstration that is mistaken for a product is a claim nobody made on purpose.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Healthcare demonstration (fixture)", robots: FIXTURE_ROBOTS };

export default async function HealthcareFixturePage() {
  if (!(await fixturesEnabled())) notFound();
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <header className="max-w-3xl">
        {/*
          No `h1` here, deliberately. `PageHeader` renders its title as an `h1` with no level to pass,
          so a wrapper heading of its own gave this page TWO — measured, 2 of 2 `h1`s. The
          demonstration IS the page, so the one `h1` belongs to its PageHeader and this disclosure sits
          above it as text. Recorded as a library finding for the component's owner: `ResultState`
          takes a `headingLevel`, `PageHeader` does not, so a PageHeader used inside a page that
          already has a heading cannot be demoted.
        */}
        <p className="font-mono text-code uppercase tracking-[0.12em] text-muted-foreground">
          Development demonstration · healthcare appointments and monitoring
        </p>
        <p className="mt-4 text-body-md text-muted-foreground">
          A composition of existing KinetixUI components over entirely synthetic data. It is not a completed
          business application, it holds no record, and it sends no request.
        </p>
        <p className="mt-3 text-body-md text-muted-foreground">
          It is also not evidence of healthcare domain coverage: <code className="font-mono">healthcare</code> is a
          registered domain in the discovery index that reaches zero capabilities, because no shipping row cites
          it. Every component used here is domain-neutral.
        </p>
      </header>
      <div className="mt-10">
        <HealthcareDemonstration />
      </div>
    </div>
  );
}
