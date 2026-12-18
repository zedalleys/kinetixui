import { render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { OnboardingGuide } from "./onboarding-guide";
import type { OnboardingFacts } from "@/lib/fixtures/onboarding-source";

/**
 * The regression this file exists for.
 *
 * The install command used to pin every package to the version in this tree:
 * `pnpm add @kinetixui/ui@0.28.0 …`. A tree version and a published version are different claims, and
 * the page's own notice says so — but the command asserted the stronger one, because a pin only
 * resolves if the registry carries that exact version. On the current tree all five pins happen to be
 * the published `latest`, so the command worked and the defect was latent. The moment a version PR
 * bumps the manifests, every pin names a version npm does not have, and the first command a newcomer
 * copies fails with ETARGET until a separate publication approval runs.
 *
 * The command is therefore unpinned, which is also what `lib/pm-commands.ts` — the one place every
 * other command on this site is written down — has always emitted for a `@kinetixui/*` package.
 *
 * `PIN` is the matcher, and the second test is its negative control: it asserts the matcher detects a
 * pin in the exact expression this component used to render, so a passing first test means the pin is
 * absent rather than that the matcher cannot see one.
 *
 * Two later regressions are held here as well, both review findings on the same page:
 *
 *   NO TOKEN STYLESHEETS. The setup went from the Tailwind preset straight to the first component. The
 *   preset only references `--primary`, `--background` and the rest; the four `@kinetixui/tokens/css*`
 *   files define them, so a newcomer following the page landed on unstyled components and a `.dark`
 *   class with no second set to switch to.
 *
 *   AN RTL DEMONSTRATION THAT DID NOT DEPEND ON DIRECTION. `SheetContent` defaults to `side="right"`,
 *   which `sheet.tsx` keeps physical on purpose, so the demo opened on the same edge in both
 *   directions while its own copy said the provider decided the edge. The logical pair is
 *   `start`/`end`, and the demo and its snippet now use `end`.
 */

/** `@kinetixui/<name>@<semver>` — a package spec that names an exact version. */
const PIN = /@kinetixui\/[a-z-]+@\d+\.\d+\.\d+/;

/** Versions no registry carries, so a pin would be a claim this tree cannot support. */
const FACTS: OnboardingFacts = {
  packages: [
    { dir: "ui-angular", name: "@kinetixui/angular", version: "0.26.3", private: false, peers: { "@kinetixui/tokens": ">=0.24.0 <0.29.0" }, exports: ["."] },
    { dir: "cli", name: "@kinetixui/cli", version: "0.28.0", private: false, peers: {}, exports: ["."] },
    { dir: "iot", name: "@kinetixui/iot", version: "0.6.0", private: false, peers: { react: ">=18" }, exports: ["."] },
    { dir: "tokens", name: "@kinetixui/tokens", version: "0.28.0", private: false, peers: {}, exports: ["."] },
    { dir: "ui", name: "@kinetixui/ui", version: "0.28.0", private: false, peers: { react: ">=18" }, exports: ["."] },
    { dir: "web-internal", name: "@kinetixui/web-internal", version: "0.0.0", private: true, peers: {}, exports: ["."] },
  ],
  platforms: [
    { id: "react", label: "React", maturity: "stable", packageName: "@kinetixui/ui", published: true, channel: "npm", note: null },
    { id: "swiftui", label: "SwiftUI", maturity: "preview", packageName: null, published: false, channel: null, note: "No package in this tree." },
  ],
  nativeDirsWithoutPackage: ["ui-compose", "ui-swiftui"],
  catalogueTotal: 109,
  tokenRoles: 67,
  tokenStylesheets: [
    "@kinetixui/tokens/css",
    "@kinetixui/tokens/css/dark",
    "@kinetixui/tokens/css/extras",
    "@kinetixui/tokens/css/extras/dark",
  ],
};

const command = () => screen.getByText(/^(pnpm add|npm install|yarn add) /).textContent ?? "";

afterEach(cleanup);

describe("onboarding install command", () => {
  it("names each installable package without pinning a version", () => {
    render(<OnboardingGuide facts={FACTS} />);
    const text = command();
    expect(text).toContain("pnpm add");
    for (const entry of FACTS.packages.filter((p) => !p.private)) {
      expect(text, entry.name).toContain(entry.name);
    }
    expect(text).not.toContain("@kinetixui/web-internal");
    expect(text, "a pin would name a version the registry may not carry").not.toMatch(PIN);
  });

  it("negative control: the matcher detects the pin the superseded expression rendered", () => {
    const superseded = `pnpm add ${FACTS.packages.filter((p) => !p.private).map((p) => `${p.name}@${p.version}`).join(" ")}`;
    expect(superseded).toMatch(PIN);
    expect(superseded).toContain("@kinetixui/ui@0.28.0");
  });
});

describe("onboarding setup sequence", () => {
  it("imports every token stylesheet, in order, before the first-component step", () => {
    render(<OnboardingGuide facts={FACTS} />);
    const css = screen.getByText(/@import "@kinetixui\/tokens\/css"/).textContent ?? "";
    for (const entry of FACTS.tokenStylesheets) {
      expect(css, entry).toContain(`@import "${entry}";`);
    }
    // In order, and all four: a partial set leaves variables undefined just as completely.
    expect(css.trim().split("\n")).toEqual(FACTS.tokenStylesheets.map((entry) => `@import "${entry}";`));

    // And before the component a reader is told to paste next. Sequence is the whole point: the
    // preset references these variables, so importing them afterwards is importing them too late.
    const body = document.body.textContent ?? "";
    expect(body.indexOf("@kinetixui/tokens/css")).toBeGreaterThan(-1);
    expect(body.indexOf("@kinetixui/tokens/css")).toBeLessThan(body.indexOf("Your first component"));
  });

  it("negative control: the superseded step 3 carried the preset alone", () => {
    // The exact content the step held before the correction — no @import line anywhere in it.
    const superseded = `import preset from "@kinetixui/ui/tailwind.config";

export default {
  presets: [preset],
  content: ["./src/**/*.{ts,tsx}", "./node_modules/@kinetixui/ui/dist/**/*.js"],
};`;
    expect(superseded).not.toContain("@import");
    for (const entry of FACTS.tokenStylesheets) expect(superseded).not.toContain(entry);
  });
});

describe("onboarding RTL demonstration", () => {
  /** `sheetVariants` paints `side="end"` with `end-0` and `side="right"` with `right-0`. */
  const placement = (element: Element) => ({
    logical: element.className.includes("end-0"),
    physical: element.className.includes("right-0"),
  });

  it("opens the demonstrated Sheet on the logical end edge rather than the physical right", async () => {
    const user = userEvent.setup();
    render(<OnboardingGuide facts={FACTS} />);
    await user.click(screen.getByRole("button", { name: /Open a Sheet in LTR/ }));
    const panel = await screen.findByRole("dialog");
    expect(placement(panel).logical, "side=\"end\" places the panel at the inline end").toBe(true);
    expect(placement(panel).physical, "side=\"right\" would pin it to the physical right in both directions").toBe(false);
  });

  it("shows the same logical side in the snippet it tells the reader to copy", () => {
    render(<OnboardingGuide facts={FACTS} />);
    const snippet = screen.getByText(/KinetixDirectionProvider dir="rtl"/).textContent ?? "";
    expect(snippet).toContain('<SheetContent side="end">');
    expect(snippet, "a bare SheetContent takes the physical default").not.toMatch(/<SheetContent>/);
  });

  it("negative control: the default side is physical, so the superseded demo could not change edge", async () => {
    // Rendered straight from the library with no `side`, which is what the demo used to do.
    const { Sheet, SheetContent, SheetTrigger, Button } = await import("@kinetixui/ui");
    const user = userEvent.setup();
    render(
      <Sheet>
        <SheetTrigger asChild>
          <Button>Open default</Button>
        </SheetTrigger>
        <SheetContent>default</SheetContent>
      </Sheet>,
    );
    await user.click(screen.getByRole("button", { name: "Open default" }));
    const panel = await screen.findByRole("dialog");
    expect(placement(panel).physical, "the default really is the physical right edge").toBe(true);
    expect(placement(panel).logical).toBe(false);
  });
});
