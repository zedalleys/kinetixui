import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OnboardingGuide } from "@/components/fixtures/onboarding-guide";
import { FIXTURE_ROBOTS, fixturesEnabled } from "@/lib/fixtures/dev-gate";
import { readOnboardingFacts } from "@/lib/fixtures/onboarding-source";

/** Developer first run, development only. Every figure is read from this tree at request time. */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Developer first run (fixture)", robots: FIXTURE_ROBOTS };

export default async function OnboardingFixturePage() {
  if (!(await fixturesEnabled())) notFound();
  const facts = await readOnboardingFacts();
  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <header className="max-w-3xl">
        <p className="font-mono text-code uppercase tracking-[0.12em] text-muted-foreground">Development fixture</p>
        <h1 className="mt-4 font-display text-display-md text-foreground">Developer first run</h1>
        <p className="mt-4 text-body-md text-muted-foreground">
          Install, Tailwind and theme setup, a first component, dark mode, right-to-left and reduced motion — with
          every package name, version and export read from this tree rather than written down.
        </p>
      </header>
      <div className="mt-10">
        <OnboardingGuide facts={facts} />
      </div>
    </div>
  );
}
