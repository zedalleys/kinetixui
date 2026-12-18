import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WorkspaceShell } from "@/components/fixtures/workspace-shell";
import { FIXTURE_ROBOTS, fixturesEnabled } from "@/lib/fixtures/dev-gate";

/** The generated-application workspace fixture. Development only; see the shell for what is synthetic. */
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Create Studio workspace (fixture)", robots: FIXTURE_ROBOTS };

export default async function WorkspaceFixturePage() {
  if (!(await fixturesEnabled())) notFound();
  return (
    <div className="mx-auto w-full max-w-[90rem] px-4 py-10 sm:px-6">
      <header className="max-w-3xl">
        <p className="font-mono text-code uppercase tracking-[0.12em] text-muted-foreground">Development fixture</p>
        <h1 className="mt-4 font-display text-display-md text-foreground">Generated application workspace</h1>
        <p className="mt-4 text-body-md text-muted-foreground">
          Inspect a synthetic application&rsquo;s page, block and component hierarchy, preview it at a real viewport
          and theme, read its quality findings, and see which export targets it is eligible for and why not.
        </p>
      </header>
      <div className="mt-10">
        <WorkspaceShell />
      </div>
    </div>
  );
}
