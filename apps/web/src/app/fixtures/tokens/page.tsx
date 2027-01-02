import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FIXTURE_ROBOTS, fixturesEnabled } from "@/lib/fixtures/dev-gate";
import { readTokenFile } from "@/lib/fixtures/token-source";
import { TokenExhibition } from "@/components/fixtures/token-exhibition";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Token exhibition — KinetixUI development fixture",
  robots: FIXTURE_ROBOTS,
};

/**
 * Each semantic file is read WITH the primitive layer it references, so `{color.navy.900}` resolves.
 * The primitive file is loaded for resolution only — its leaves are not mixed into the semantic result,
 * which is what keeps "47 semantic roles" from quietly becoming "47 roles and 200 ramp steps".
 */
export default async function TokenExhibitionPage() {
  if (!(await fixturesEnabled())) notFound();

  const [
    colorPrimitives,
    colorLight,
    colorDark,
    dimension,
    typographyPrimitives,
    typographySemantic,
    shadow,
    shadowDark,
    motion,
    opacity,
    zIndex,
    interaction,
  ] = await Promise.all([
    readTokenFile("primitives/color.json"),
    readTokenFile("semantic/color.light.json", ["primitives/color.json", "primitives/opacity.json"]),
    readTokenFile("semantic/color.dark.json", ["primitives/color.json", "primitives/opacity.json"]),
    readTokenFile("primitives/dimension.json"),
    readTokenFile("primitives/typography.json"),
    readTokenFile("semantic/typography.json", ["primitives/typography.json", "primitives/dimension.json"]),
    readTokenFile("semantic/shadow.json", ["primitives/color.json", "primitives/dimension.json", "primitives/opacity.json"]),
    readTokenFile("semantic/shadow.dark.json", ["primitives/color.json", "primitives/dimension.json", "primitives/opacity.json"]),
    readTokenFile("primitives/motion.json"),
    readTokenFile("primitives/opacity.json"),
    readTokenFile("primitives/z-index.json"),
    readTokenFile("primitives/interaction.json"),
  ]);

  return (
    <TokenExhibition
      data={{
        colorPrimitives,
        colorLight,
        colorDark,
        dimension,
        typographyPrimitives,
        typographySemantic,
        shadow,
        shadowDark,
        motion,
        opacity,
        zIndex,
        interaction,
      }}
    />
  );
}
