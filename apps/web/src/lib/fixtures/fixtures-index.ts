/**
 * The fixtures index, as data.
 *
 * It lives here rather than in `app/fixtures/page.tsx` because a Next route module may export only
 * the route contract: exporting this list from the page made `next build` fail type generation
 * ("Property 'FIXTURES' is incompatible with index signature"). A module of its own is also what lets
 * the test below bind each href to a route file on disk — the index shipped two links that 404ed.
 */
export const FIXTURES = [
  {
    href: "/fixtures/playground",
    title: "Component playground",
    description:
      "Sixteen components, driven by the props their own source declares, in a separate document where the theme and the viewport width are real rather than simulated.",
  },
  {
    href: "/fixtures/tokens",
    title: "Token exhibition",
    description:
      "Every published token group rendered from the generated token files, with its resolved value in both themes.",
  },
  {
    href: "/fixtures/motion",
    title: "Motion reference",
    description:
      "The motion families the repository verifies, each with its trigger, its property, its duration and easing from the motion contract, and its reduced-motion behaviour.",
  },
  {
    href: "/fixtures/create-studio",
    title: "Create Studio intake",
    description:
      "Being asked what to build, and being told what the catalogue can and cannot do before committing \u2014 every industry, capability and platform figure read from the registries at request time.",
  },
  {
    href: "/fixtures/create-studio/workspace",
    title: "Generated application workspace",
    description:
      "A synthetic application's page and component hierarchy, previewed at a real viewport and theme, with its quality findings and its export eligibility.",
  },
  {
    href: "/fixtures/industry/healthcare",
    title: "Healthcare appointments — demonstration",
    description:
      "A composition of existing components and blocks over synthetic data. A demonstration of design-system quality, not a product.",
  },
  {
    href: "/fixtures/onboarding",
    title: "Developer first run",
    description:
      "Installation, theme setup, first component, dark mode and RTL — with every package name and version read from this tree rather than written down.",
  },
] as const;
