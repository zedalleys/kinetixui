import { headers } from "next/headers";

/**
 * The gate every development-only fixture under /fixtures passes through.
 *
 * It is deliberately the SAME triple condition `app/api/create-studio/route.ts` already requires —
 * `NODE_ENV === "development"`, an explicit `KINETIX_FIXTURES=1`, and a loopback host — rather than a
 * second, differently-shaped gate. Three conditions that have to agree is the property worth copying:
 * a production build cannot satisfy the first, a shared development server cannot satisfy the second
 * without someone deciding to, and a tunnelled or proxied host cannot satisfy the third.
 *
 * Why these pages are gated at all. They are UX fixtures: surfaces built to evaluate and demonstrate
 * the design system's quality, holding synthetic data and, in one case, an intake flow whose generator
 * belongs to another workstream. None of them is a product claim. A fixture reachable in production
 * would be read as one, so it is not reachable there.
 *
 * Why the route is absent from `ROUTE_SEO`, the sitemap and the search index. A route table entry is
 * how this site declares a page public; the three consumers read that table. Staying out of it is what
 * keeps a fixture out of all three without editing any of them, which is also why each fixture page
 * carries its own `robots: { index: false, follow: false }` rather than relying on the omission.
 *
 * Every fixture page is `force-dynamic` as well, so `next build` prerenders no HTML for it: the SEO
 * gate reads the built HTML inventory, and a page with no built HTML cannot enter that inventory as
 * an orphan, a missing canonical or a duplicate title.
 */
export const FIXTURE_ROBOTS = { index: false, follow: false } as const;

const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];

export async function fixturesEnabled(): Promise<boolean> {
  if (process.env.NODE_ENV !== "development") return false;
  if (process.env.KINETIX_FIXTURES !== "1") return false;
  try {
    const host = (await headers()).get("host");
    if (!host) return false;
    return LOOPBACK.includes(new URL(`http://${host}`).hostname);
  } catch {
    return false;
  }
}

/** The sentence a reader sees instead of a fixture when the gate is shut, worded for a developer. */
export const FIXTURE_UNAVAILABLE =
  "KinetixUI development fixtures run only on a local development server started with KINETIX_FIXTURES=1.";
