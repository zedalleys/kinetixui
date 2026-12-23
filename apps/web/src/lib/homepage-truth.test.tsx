import { readFileSync } from "node:fs";
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "../app/page";

// <Reveal> (used throughout the homepage) observes its own mount with IntersectionObserver, which jsdom does
// not implement. A minimal stub is enough — this test cares about rendered content, not scroll-triggered reveal.
vi.stubGlobal(
  "IntersectionObserver",
  class {
    observe() {}
    disconnect() {}
    unobserve() {}
  },
);
// HeroCommand checks prefers-reduced-motion on mount; jsdom has no matchMedia. `true` also keeps its typing
// animation static, which is irrelevant to what this file asserts.
window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener() {}, removeEventListener() {} }) as never;
import { componentTotal } from "./platform-support";
import { PLATFORMS, PLATFORM_DEFINITIONS } from "./platform-parity";
import {
  NATIVE_IMPLEMENTATION_COUNT,
  SOURCE_ONLY_PLATFORMS,
  installableSentence,
  nativeSentence,
  platformSentence,
  sourceOnlySentence,
  webSentence,
} from "./platform-prose";
import { documentedExceptionCount, fullCoverageCount, projectLicense, projectVersion } from "./project-stats";

/**
 * The homepage is marketing copy read by prospective adopters — it is exactly the surface that drifted before
 * (a hand-typed "72" component count, "License: Beta"). This file guards two things: that the source has no
 * literal digits for a derivable fact, and that what actually renders matches the repository's current truth.
 */
// Vitest runs with apps/web as the root.
const source = readFileSync("src/app/page.tsx", "utf8");

describe("homepage source: no hand-typed facts", () => {
  it("derives its numbers from project-stats / platform-support, not from a literal SPEC array", () => {
    expect(source).toMatch(/from "@\/lib\/project-stats"/);
    expect(source).toMatch(/componentPlatformCount|componentTotal/);
  });

  it("never claims HTML/CSS as a fifth component implementation platform", () => {
    expect(source).not.toMatch(/HTML\s*\+\s*CSS/);
  });

  it("never writes a bare numeric literal next to the old SPEC labels (the exact shape of the drift this guards)", () => {
    /*
     * The drift this guards is a *fact* typed into the spec panel: 72 components, an "05" platform-target
     * count, "Beta" as a licence value.
     *
     * It used to ban those three strings anywhere in the file, which stopped working the moment the page
     * legitimately grew past four sections — `<SectionHead index="05">` is an ordinal, not a count of
     * anything, and failing on it taught nobody anything. So the numeric rule is scoped to the SPEC array
     * and strengthened while it is there: *no* quoted digit-only literal may appear inside it, which covers
     * the next wrong number as well as the last one. Every value must come through `String(<derived>)`.
     *
     * "72" and "Beta" stay banned file-wide: neither is ever a section ordinal, so neither has an innocent
     * reading here.
     */
    const spec = /const SPEC: \[string, string\]\[\] = \[[\s\S]*?\n\];/.exec(source)?.[0];
    expect(spec, "the SPEC array should still be findable, or this test is checking nothing").toBeTruthy();
    expect(spec, "SPEC holds a hand-typed number; derive it instead").not.toMatch(/"\d+"/);

    for (const banned of ['"72"', '"Beta"']) expect(source).not.toContain(banned);
  });
});

/**
 * The cross-platform claim is easy to overstate. Two things share a source and two things do not: the DTCG token
 * file generates every platform's token artefacts, while React, SwiftUI, Jetpack Compose and Flutter each hold a
 * separate, hand-written implementation of the same component contract. Copy that says or implies the React source
 * is compiled/transpiled into the native ones is simply false, and it is the kind of claim a reader checks.
 */
const TRANSPILATION_CLAIMS: [RegExp, string][] = [
  [/transpil/i, "nothing here transpiles anything"],
  [/\bsource compiles\b/i, "the retracted 'the same source compiles to …' claim"],
  [/compil\w* (?:in)?to (?:real |native )*(?:swiftui|jetpack compose|compose|flutter|kotlin|swift|dart)\b/i, "components are not compiled into a native framework"],
  [/components? for (?:\w+, )*swiftui/i, "'… into tokens and components for React, SwiftUI …' — components are not generated per platform"],
];

describe("architecture wording: token generation vs native implementation", () => {
  const readme = readFileSync("../../README.md", "utf8");
  const flagship = readFileSync("src/components/cross-platform-flagship.tsx", "utf8");

  it("never claims, in the homepage or flagship source, that component code is compiled into a native framework", () => {
    for (const [pattern, why] of TRANSPILATION_CLAIMS) {
      expect(source, why).not.toMatch(pattern);
      expect(flagship, why).not.toMatch(pattern);
    }
  });

  it("never makes that claim in the README's flagship pitch either", () => {
    for (const [pattern, why] of TRANSPILATION_CLAIMS) expect(readme, why).not.toMatch(pattern);
  });

  it("states the real architecture: tokens generated, components implemented natively", () => {
    expect(source).toMatch(/tokens are generated/i);
    expect(source).toMatch(/implement the same component contract natively/i);
  });
});

describe("homepage rendering: matches the repository's current truth", () => {
  // fresh render per test: @testing-library/react's auto-cleanup unmounts after each test, so a render captured
  // once at describe-body scope would leave later tests reading an empty, unmounted container.
  let text: () => string;
  beforeEach(() => {
    const { container } = render(<HomePage />);
    text = () => container.textContent ?? "";
  });

  it("shows the real component total and platform count, not a stale figure", () => {
    expect(text()).toContain(String(componentTotal));
    // `toContain("4")` sat here as "four component platforms" and asserted nothing: a bare "4" occurs all
    // over a page full of fractions, and it was still passing after the count became five. The real claim is
    // that the page names every platform the manifest has, which the hero's derived sentence carries.
    expect(text()).toContain(platformSentence);
  });

  it("shows the real package version and MIT as the license — and never 'Beta' as a license value", () => {
    expect(text()).toContain(`v${projectVersion}`);
    expect(text()).toContain(projectLicense);
    expect(projectLicense).toBe("MIT");
  });

  it("shows the derived platform-parity trust line, not a hand-typed one", () => {
    expect(text()).toContain(`${fullCoverageCount}/${componentTotal}`);
    expect(text()).toContain(`${documentedExceptionCount} documented`);
  });

  it("does not claim the design is 'identical everywhere'", () => {
    expect(text().toLowerCase()).not.toContain("identical everywhere");
  });

  it("never calls the catalogue total a component count (CLAIMS.md B2: 97 components + 1 recipe)", () => {
    expect(text()).not.toMatch(new RegExp(`\\b${componentTotal}\\s+(?:React\\s+)?components\\b`));
    expect(text()).not.toMatch(new RegExp(`/${componentTotal}\\s+components\\b`));
  });

  it("names the installed token engine without a stale version", () => {
    expect(text()).toContain("Style Dictionary");
    expect(text()).not.toMatch(/Style Dictionary v\d/);
  });

  it("never renders HTML/CSS as a platform name in the marquee", () => {
    expect(text()).not.toMatch(/HTML\s*\+\s*CSS/);
  });

  it("renders the flagship cross-platform demo, not the old static button/input strip", () => {
    // the live preview mounts on the client as its tile nears the screen (MountNear); the server renders its
    // tile, its compiled-copies strip and the reserved slot it mounts into
    expect(text()).toContain("Notification preferences");
    expect(text()).toContain("Compiled copies of this recipe");
    expect(text()).not.toContain("Rendered by @kinetixui/ui");
  });
});

/**
 * Hero hierarchy, which is a truth problem as much as a layout one.
 *
 * On a 390×800 phone viewport the hero put the primary CTA at y≈763 and the install command at y≈939:
 * a visitor saw a badge, a headline and three architecture paragraphs, and nothing clickable at all
 * without scrolling a full screen. The fix was ordering, not deletion — so the thing worth guarding is
 * the ORDER, plus the fact that none of the relocated detail went missing.
 *
 * Pixel positions are deliberately not asserted here: jsdom has no layout, and a test that pretended
 * otherwise would be measuring nothing. What this can check honestly is DOM order and presence, which is
 * what actually regressed.
 */
describe("hero hierarchy: action before architecture", () => {
  const order = (container: HTMLElement) => {
    const nodes = [...container.querySelectorAll("h1, a, p")];
    /** Index of the first node whose text contains `needle`, or -1. */
    return (needle: string) => nodes.findIndex((n) => (n.textContent ?? "").includes(needle));
  };

  it("puts the headline, the supporting paragraph and both CTAs before any architecture prose", () => {
    const { container } = render(<HomePage />);
    const at = order(container);

    const headline = at("Stop your web and native apps");
    const supporting = at("A shared design foundation for");
    const primary = at("Explore components");
    const secondary = at("View platform coverage");
    const architecture = at("One DTCG token source generates");

    for (const [name, i] of Object.entries({ headline, supporting, primary, secondary, architecture })) {
      expect(i, `the hero no longer renders the ${name}`).toBeGreaterThanOrEqual(0);
    }
    expect(headline).toBeLessThan(supporting);
    expect(supporting).toBeLessThan(primary);
    expect(primary).toBeLessThan(secondary);
    expect(secondary, "the architecture paragraph is back in front of the CTAs").toBeLessThan(architecture);
  });

  it("carries exactly one paragraph between the headline and the primary CTA", () => {
    const { container } = render(<HomePage />);
    const nodes = [...container.querySelectorAll("h1, p, a")];
    const h1 = nodes.findIndex((n) => n.tagName === "H1");
    const cta = nodes.findIndex((n) => (n.textContent ?? "").includes("Explore components"));
    const between = nodes.slice(h1 + 1, cta).filter((n) => n.tagName === "P");
    expect(between.map((n) => n.textContent?.slice(0, 40))).toHaveLength(1);
    // Short enough to read before deciding, long enough to say something.
    const words = (between[0]!.textContent ?? "").trim().split(/\s+/).length;
    expect(words, "the hero's supporting paragraph has grown back into an essay").toBeLessThanOrEqual(45);
    /*
     * The floor is derived from the sentence it is guarding, not typed.
     *
     * It read `toBeGreaterThanOrEqual(20)`, which was written when this paragraph carried two
     * sentences and the second one repeated the supporting line beneath it word for word. M5.72
     * removed that sentence, which is the point of the floor: the paragraph must frame the derived
     * platform sentence, not merely print it.
     *
     * A literal would stop biting the moment a platform is added and `platformSentence` grows past
     * it — the same shape as the count guard two tests below, which went quiet when the number it
     * named stopped being the number on the page. Three words of framing around the derived
     * sentence is the actual requirement, so that is what is asserted.
     */
    const derived = platformSentence.trim().split(/\s+/).length;
    expect(words, "the hero's supporting paragraph is the platform list with nothing around it")
      .toBeGreaterThanOrEqual(derived + 3);
  });

  it("does not make the beta badge the first thing in the hero", () => {
    const { container } = render(<HomePage />);
    const at = order(container);
    const badge = at("Beta — every package is 0.x");
    expect(badge, "the beta disclosure should still be on the page").toBeGreaterThanOrEqual(0);
    expect(badge, "the badge is above the headline again, pushing it out of the first viewport").toBeGreaterThan(
      at("Stop your web and native apps"),
    );
    expect(badge, "the badge is back in front of the primary CTA").toBeGreaterThan(at("Explore components"));
  });

  it("keeps every relocated claim on the page, generated rather than retyped", () => {
    const { container } = render(<HomePage />);
    const text = container.textContent ?? "";
    // The architecture half.
    expect(text).toContain("One DTCG token source generates");
    expect(text).toContain(platformSentence);
    expect(text).toContain("implement the same component contract natively");
    expect(text).toContain("checked against real source in CI");
    // The distribution half, including the maturity word, which is the part that must never be dropped.
    expect(text).toContain(installableSentence);
    expect(text).toContain(sourceOnlySentence);
    expect(text).toContain("not yet distributed as packages");
    for (const p of SOURCE_ONLY_PLATFORMS) expect(text).toContain(PLATFORM_DEFINITIONS[p].label);
  });
});

/**
 * Evaluator-journey audit, F-12 and F-25. Behavioural: these read the rendered page, so a reworded label that keeps
 * the meaning passes and a reverted target does not.
 */
describe("homepage platform wording and destinations", () => {
  it("sends the closer's Get started to setup, not to the Introduction", () => {
    const { getByRole } = render(<HomePage />);
    expect(getByRole("link", { name: /^Get started/ })).toHaveAttribute("href", "/docs/installation");
  });

  it("names every platform in static hero text, so phones are told which platforms the headline counts", () => {
    const { container } = render(<HomePage />);
    const line = container.querySelector("[data-hero-platforms]");
    expect(line, "the static platform line is gone from the hero").not.toBeNull();
    for (const p of PLATFORMS) expect(line!.textContent).toContain(PLATFORM_DEFINITIONS[p].label);
    // carried with Angular's maturity, not flattened
    expect(line!.textContent).toContain(platformSentence);
    // and it is not hidden at any breakpoint
    expect(line!.className).not.toMatch(/(^|\s)(hidden|sr-only)(\s|$)|max-\w+:hidden/);
  });

  /*
   * This rule used to read `not.toMatch(/four native implementations/i)`, and it could not fail.
   *
   * It was written when the manifest had four implementation platforms. Angular arrived, the hero's count
   * came from `countWord(componentPlatformCount)` and became "Five native implementations.", and the guard
   * went on checking the previous number — so the page shipped, and production served, a sentence calling
   * two web libraries native. The literal number was the bug in the test as well as in the copy.
   *
   * The rule is now derived from the same field the claim is about: no count of implementations may be
   * called native unless it equals the number of platforms whose `family` is actually "native".
   */
  it("never calls more implementations native than the manifest says are native", () => {
    const { container } = render(<HomePage />);
    const text = container.textContent ?? "";
    const NUMBER_WORDS: Record<string, number> = {
      zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    };
    const claimed = [...text.matchAll(/\b(\w+)\s+native\s+(?:implementations|platforms|libraries)\b/gi)].map(
      (m) => NUMBER_WORDS[m[1]!.toLowerCase()] ?? Number(m[1]),
    );
    for (const n of claimed) {
      if (Number.isFinite(n)) {
        expect(n, `the page calls ${n} implementations native; the manifest has ${NATIVE_IMPLEMENTATION_COUNT}`).toBe(
          NATIVE_IMPLEMENTATION_COUNT,
        );
      }
    }
    expect(text).not.toMatch(/on all \d+ platforms/i);
    expect(text).toMatch(/on all \d+ catalogue-complete platforms/);
  });

  /** The rule above says nothing unless it would fire on the sentence that shipped. */
  it("would reject the headline that shipped, and accept a true native count", () => {
    const fire = (t: string) =>
      [...t.matchAll(/\b(\w+)\s+native\s+(?:implementations|platforms|libraries)\b/gi)].map((m) =>
        ({ zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5 } as Record<string, number>)[m[1]!.toLowerCase()],
      );
    expect(fire("One design language. Five native implementations.")).toEqual([PLATFORMS.length]);
    expect(PLATFORMS.length).not.toBe(NATIVE_IMPLEMENTATION_COUNT);
    expect(fire("Three native implementations.")).toEqual([NATIVE_IMPLEMENTATION_COUNT]);
  });

  it("names the web implementations as web and the native ones as native, from the manifest", () => {
    const { container } = render(<HomePage />);
    const text = container.textContent ?? "";
    expect(text).toContain(webSentence);
    expect(text).toContain(nativeSentence);
  });

  it("does not file the IoT module link as a docs CTA", () => {
    const { getByRole } = render(<HomePage />);
    expect(getByRole("link", { name: /^Explore IoT/ })).toHaveAttribute("data-analytics-cta", "explore_iot");
  });
});
