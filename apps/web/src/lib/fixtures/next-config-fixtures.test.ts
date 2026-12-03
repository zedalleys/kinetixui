import { describe, expect, it, vi } from "vitest";

/**
 * The assertion that makes the `/fixtures/*` framing relaxation safe to have added at all.
 *
 * `next.config.mjs` reads `process.env.NODE_ENV` at MODULE SCOPE, so the config object is a function of
 * the environment at import time. The only way to check both policies is to import it twice under two
 * environments, with the module registry reset between — which is what `vi.resetModules()` ahead of
 * each import does here. Reading the file as text and matching on `isDev` would assert the source says
 * the right thing; this asserts the config IS the right thing.
 *
 * Two claims, in the order that matters:
 *
 *   1. Under production, the emitted header list is EXACTLY the two entries that were there before —
 *      no `/fixtures/*` entry, `frame-ancestors 'none'` intact, `X-Frame-Options: DENY` intact.
 *   2. Under development, the extra entry exists, names `'self'` and not a wildcard, and leaves every
 *      other directive of the policy identical to the site-wide one.
 *
 * Claim 1 is the one worth the machinery. A relaxation that reaches production would be a real
 * regression in a real security header, and "I only put it behind isDev" is a statement about intent.
 */

async function headersUnder(nodeEnv: "production" | "development") {
  const previous = process.env.NODE_ENV;
  // NODE_ENV is readonly in the Next type augmentation; the assignment is the point of the test.
  (process.env as Record<string, string>).NODE_ENV = nodeEnv;
  vi.resetModules();
  // A static specifier: Vite cannot resolve a templated one, and `resetModules` is what makes the
  // second import re-evaluate the module under the environment set above.
  const config = (await import("../../../next.config.mjs")).default;
  if (!config.headers) throw new Error("next.config.mjs no longer declares headers()");
  const entries = await config.headers();
  (process.env as Record<string, string>).NODE_ENV = previous ?? "test";
  return entries as { source: string; headers: { key: string; value: string }[] }[];
}

const find = (
  entries: { source: string; headers: { key: string; value: string }[] }[],
  source: string,
) => entries.find((entry) => entry.source === source);

const value = (entry: { headers: { key: string; value: string }[] } | undefined, key: string) =>
  entry?.headers.find((header) => header.key === key)?.value;

describe("the /fixtures framing relaxation", () => {
  it("does not exist in a production build", async () => {
    const entries = await headersUnder("production");
    expect(entries.map((entry) => entry.source)).toEqual(["/:path*", "/r/:path*"]);
    expect(find(entries, "/fixtures/:path*")).toBeUndefined();
  });

  it("leaves the production site-wide policy refusing every framer", async () => {
    const entries = await headersUnder("production");
    const site = find(entries, "/:path*");
    expect(value(site, "Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(value(site, "X-Frame-Options")).toBe("DENY");
  });

  it("exists in development, scoped to /fixtures and to the same origin", async () => {
    const entries = await headersUnder("development");
    const fixtures = find(entries, "/fixtures/:path*");
    expect(fixtures).toBeDefined();
    expect(value(fixtures, "Content-Security-Policy")).toContain("frame-ancestors 'self'");
    expect(value(fixtures, "Content-Security-Policy")).not.toContain("frame-ancestors *");
    expect(value(fixtures, "X-Frame-Options")).toBe("SAMEORIGIN");
  });

  it("changes nothing in the policy but the one directive", async () => {
    const entries = await headersUnder("development");
    const site = (value(find(entries, "/:path*"), "Content-Security-Policy") ?? "").split("; ");
    const fixtures = (value(find(entries, "/fixtures/:path*"), "Content-Security-Policy") ?? "").split("; ");
    expect(fixtures.length).toBe(site.length);
    const differing = site.filter((directive, index) => directive !== fixtures[index]);
    expect(differing).toEqual(["frame-ancestors 'none'"]);
  });

  it("still leaves the site-wide entry refusing every framer in development", async () => {
    const entries = await headersUnder("development");
    expect(value(find(entries, "/:path*"), "Content-Security-Policy")).toContain("frame-ancestors 'none'");
  });
});
