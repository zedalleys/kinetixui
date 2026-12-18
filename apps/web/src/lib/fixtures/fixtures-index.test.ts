/**
 * The fixtures index listed two routes that returned 404.
 *
 * It was written while the routes were planned and committed before they existed, so the index
 * promised a reader two pages that were not there. A list of links maintained by hand next to the
 * routes it links to will do that again, so it is bound here: every href must have a route file.
 */
import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import path from "node:path";
import { FIXTURES } from "./fixtures-index";

const APP = path.resolve(process.cwd(), "src/app");

describe("the fixtures index", () => {
  it("lists at least one fixture", () => {
    expect(FIXTURES.length).toBeGreaterThan(0);
  });

  it("links only to routes that exist on disk", () => {
    for (const fixture of FIXTURES) {
      const route = path.join(APP, fixture.href.replace(/^\//, ""), "page.tsx");
      expect(existsSync(route), `${fixture.href} is listed but ${path.relative(process.cwd(), route)} does not exist`).toBe(true);
    }
  });

  it("gives every fixture a distinct href and a description worth reading", () => {
    const hrefs = FIXTURES.map((fixture) => fixture.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const fixture of FIXTURES) {
      expect(fixture.title.length, fixture.href).toBeGreaterThan(4);
      expect(fixture.description.length, fixture.href).toBeGreaterThan(40);
    }
  });
});
