import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FIXTURE_ROBOTS, fixturesEnabled } from "@/lib/fixtures/dev-gate";
import { readMotionReference } from "@/lib/fixtures/motion-source";
import { MotionReferencePage } from "@/components/fixtures/motion-reference";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Motion reference — KinetixUI development fixture",
  robots: FIXTURE_ROBOTS,
};

export default async function MotionFixturePage() {
  if (!(await fixturesEnabled())) notFound();
  return <MotionReferencePage reference={await readMotionReference()} />;
}
