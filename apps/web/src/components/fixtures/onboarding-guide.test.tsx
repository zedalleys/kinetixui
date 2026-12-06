import { render, screen, cleanup } from "@testing-library/react";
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
