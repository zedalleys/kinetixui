import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CreateIntake } from "@/components/fixtures/create-intake";
import { FIXTURE_ROBOTS, FIXTURE_UNAVAILABLE, fixturesEnabled } from "@/lib/fixtures/dev-gate";
import { readDomainReach, readIntakeRegistry } from "@/lib/fixtures/create-intake-source";

/**
 * /fixtures/create-studio — the Create Studio intake experience as an isolated development fixture.
 *
 * Isolated on purpose. The live `/create` route is the theme customization workspace and the Create
 * Studio engine, generator, exporter and capability contract belong to M5.56; this fixture touches
 * none of them. What it owns is the experience of being asked what to build and being told, before
 * committing, what the catalogue can and cannot do — read from the repository's own registries.
 */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Create Studio intake (fixture)", robots: FIXTURE_ROBOTS };

export default async function CreateStudioFixturePage() {
  if (!(await fixturesEnabled())) notFound();
  const [registry, reach] = await Promise.all([readIntakeRegistry(), readDomainReach()]);
  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <header className="max-w-3xl">
        <p className="font-mono text-code uppercase tracking-[0.12em] text-muted-foreground">Development fixture</p>
        <h1 className="mt-4 font-display text-display-md text-foreground">Create Studio intake</h1>
        <p className="mt-4 text-body-md text-muted-foreground">{FIXTURE_UNAVAILABLE}</p>
        <p className="mt-3 text-body-md text-muted-foreground">
          Every industry, capability and platform figure below is read from <code className="font-mono">discovery-index.json</code>{" "}
          and <code className="font-mono">components.manifest.json</code> at request time. The generation step is a
          rehearsal of the surface&rsquo;s states: no model is called and no code is produced.
        </p>
      </header>
      <div className="mt-10">
        <CreateIntake registry={registry} reach={reach} />
      </div>
    </div>
  );
}
