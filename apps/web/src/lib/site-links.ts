import uiPkg from "@kinetixui/ui/package.json";

/**
 * The part of the site's identity that every page's header needs: the product's addresses, its version and the
 * primary navigation.
 *
 * It is separate from `lib/site.ts` because of what that module does when it loads. It builds the docs
 * navigation, which pulls the component taxonomy, the platform manifest and the IoT manifest, and any client
 * component that imports one string from it ships and runs all of that before the page can hydrate. A client
 * component that is on every page imports from here. `site.ts` re-exports these, so there is one definition.
 */
export const siteLinks = {
  name: "KinetixUI",
  url: "https://kinetixui.com",
  repo: "https://github.com/zedalleys/kinetixui",
  figma: "https://www.figma.com/design/GQXTKKJAPbawd4wcuE77Pf/KinetixUI?node-id=3877-10388",
  // Read from @kinetixui/ui at build time — @kinetixui/{ui,cli,tokens} are a
  // changesets `fixed` group, so this one number tracks all three.
  version: uiPkg.version,
  license: uiPkg.license,
};

export type NavItem = {
  title: string;
  href: string;
  /** show a "soon" marker in the nav; the route is a coming-soon page */
  soon?: boolean;
  /** a short status tag shown beside the title (e.g. a platform's maturity) — derive it, never type it */
  badge?: string;
};

export const mainNav: NavItem[] = [
  { title: "Docs", href: "/docs" },
  { title: "Components", href: "/components" },
  { title: "Blocks", href: "/blocks" },
  { title: "Charts", href: "/charts" },
  { title: "Infographic", href: "/infographic" },
  { title: "Themes", href: "/themes" },
  { title: "Create", href: "/create" },
  // A module, beside Create, rather than a sixth entry in any platform list: IoT adds a domain vocabulary on
  // top of the token contract, it does not re-implement the component surface for a platform.
  //
  // No `badge` here on purpose. The primary nav and the mobile sheet render `soon` but not `badge` — badges are
  // a docs-sidebar affordance — so one would be a prop that silently does nothing, and IoT would be the only
  // item in an eight-item bar carrying a maturity. The module's maturity is stated where someone reads it: the
  // /iot hero, the homepage module section, and the docs sidebar entry below.
  { title: "IoT", href: "/iot" },
];
