"use client";

import * as React from "react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CodeBlock,
  DescriptionList,
  DescriptionListItem,
  Inform,
  KinetixDirectionProvider,
  SegmentedControl,
  SegmentedControlItem,
  Sheet,
  SheetContent,
  SheetTrigger,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@kinetixui/ui";
import type { OnboardingFacts } from "@/lib/fixtures/onboarding-source";

/**
 * Developer first run.
 *
 * Every package name, version, peer range and export on this page is read from this tree by
 * `onboarding-source.ts`, and every symbol the snippets import is asserted against the built
 * library's exports by its test. What the page CANNOT establish — that a registry carries these
 * versions — it says instead of implying.
 *
 * Each step that can be demonstrated is demonstrated: dark mode, RTL and reduced motion are live
 * below, not described.
 */

const MANAGERS = ["pnpm", "npm", "yarn"] as const;

export function OnboardingGuide({ facts }: { facts: OnboardingFacts }) {
  const [manager, setManager] = React.useState<(typeof MANAGERS)[number]>("pnpm");
  const [dir, setDir] = React.useState<"ltr" | "rtl">("ltr");

  const installable = facts.packages.filter((entry) => !entry.private);
  const ui = installable.find((entry) => entry.name === "@kinetixui/ui") ?? installable[0];
  const add = manager === "npm" ? "npm install" : manager === "yarn" ? "yarn add" : "pnpm add";

  return (
    <div className="space-y-10">
      <Inform variant="warning">
        The versions below are what this tree holds. They are not a statement about npm: a local
        version and a published version are different claims, and the table marks which platforms are
        published at all. That is why the install command below pins no version — a tree version that is not
        published yet would make it fail — so it installs whatever the registry currently carries.
        Install the packages together, in one command: the Angular package declares a peer range on the
        tokens package, and pnpm and Yarn only warn when that range is unmet rather than refusing.
      </Inform>

      <section className="space-y-4" aria-labelledby="install-heading">
        <h2 id="install-heading" className="font-display text-title-md text-foreground">
          1 · Install
        </h2>
        <SegmentedControl value={manager} onValueChange={(value) => setManager(value as typeof manager)}>
          {MANAGERS.map((entry) => (
            <SegmentedControlItem key={entry} value={entry}>
              {entry}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
        <CodeBlock
          language="bash"
          code={`${add} ${installable.map((entry) => entry.name).join(" ")}`}
        />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Package</TableHead>
              <TableHead>Version in this tree</TableHead>
              <TableHead>Peers</TableHead>
              <TableHead>Entry points</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {installable.map((entry) => (
              <TableRow key={entry.name}>
                <TableCell className="whitespace-nowrap font-mono text-code">{entry.name}</TableCell>
                <TableCell className="font-mono text-code">{entry.version}</TableCell>
                <TableCell className="font-mono text-[0.6875rem]">
                  {Object.entries(entry.peers).map(([name, range]) => `${name} ${range}`).join(", ") || "none"}
                </TableCell>
                <TableCell className="break-all font-mono text-[0.6875rem]">
                  {entry.exports.join(" · ") || "unstated"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <p className="text-body-sm text-muted-foreground">
          {facts.nativeDirsWithoutPackage.length} directories in <code className="font-mono">packages/</code> carry
          no npm manifest — {facts.nativeDirsWithoutPackage.join(", ")} — because they are native targets rather
          than npm packages. There is nothing to install for them.
        </p>
      </section>

      <section className="space-y-4" aria-labelledby="platforms-heading">
        <h2 id="platforms-heading" className="font-display text-title-md text-foreground">
          2 · Which platform you can actually ship on
        </h2>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
          {facts.platforms.map((platform) => (
            <Card key={platform.id}>
              <CardContent className="space-y-2 pt-6">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{platform.label}</span>
                  <Badge variant={platform.maturity === "stable" ? "default" : "outline"}>{platform.maturity}</Badge>
                  <Badge variant={platform.published ? "default" : "destructive"}>
                    {platform.published ? "published" : "not published"}
                  </Badge>
                </div>
                <p className="break-all font-mono text-code text-muted-foreground">
                  {platform.packageName ?? "no package"}
                  {platform.channel ? ` · ${platform.channel}` : ""}
                </p>
                {platform.note ? <p className="text-body-sm text-muted-foreground">{platform.note}</p> : null}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section className="space-y-4" aria-labelledby="theme-heading">
        <h2 id="theme-heading" className="font-display text-title-md text-foreground">
          3 · Tailwind and the theme
        </h2>
        <p className="text-body-md text-muted-foreground">
          The library ships its own Tailwind preset at <code className="font-mono">{ui.name}/tailwind.config</code>,
          and the theme is {facts.tokenRoles} semantic CSS variables. Setting those variables is the whole of
          theming: no component reads a hard-coded colour.
        </p>
        <p className="text-body-md text-muted-foreground">
          Which is why the stylesheets come first. The preset <em>references</em>{" "}
          <code className="font-mono">--primary</code>, <code className="font-mono">--background</code> and the rest;
          it does not define them. Import all {facts.tokenStylesheets.length} into your global stylesheet, in this
          order, or every component renders with its token values unresolved — and adding{" "}
          <code className="font-mono">.dark</code> later has no second set to switch to.
        </p>
        <CodeBlock
          language="css"
          filename="src/app/globals.css"
          code={facts.tokenStylesheets.map((entry) => `@import "${entry}";`).join("\n")}
        />
        <CodeBlock
          language="ts"
          filename="tailwind.config.ts"
          code={`import preset from "${ui.name}/tailwind.config";

export default {
  presets: [preset],
  content: ["./src/**/*.{ts,tsx}", "./node_modules/${ui.name}/dist/**/*.js"],
};`}
        />
      </section>

      <section className="space-y-4" aria-labelledby="first-heading">
        <h2 id="first-heading" className="font-display text-title-md text-foreground">
          4 · Your first component
        </h2>
        <CodeBlock
          language="tsx"
          filename="app/page.tsx"
          code={`import { Button, Card, CardContent, CardHeader } from "${ui.name}";

export default function Page() {
  return (
    <Card>
      <CardHeader>Welcome</CardHeader>
      <CardContent>
        <Button variant="Primary">Get started</Button>
      </CardContent>
    </Card>
  );
}`}
        />
        <Card>
          <CardHeader>
            <h3 className="font-display text-title-sm font-semibold leading-none tracking-tight">
              That snippet, rendered
            </h3>
          </CardHeader>
          <CardContent>
            <Button variant="Primary">Get started</Button>
          </CardContent>
        </Card>
        <p className="text-body-sm text-muted-foreground">
          Note the capitalised variant: this library&rsquo;s Button variants are{" "}
          <code className="font-mono">Primary</code>, <code className="font-mono">Secondary</code>,{" "}
          <code className="font-mono">Outline</code>, <code className="font-mono">Destructive</code>,{" "}
          <code className="font-mono">Ghost</code> and <code className="font-mono">Link</code>. A lowercase value
          is a type error, and it is the first thing a newcomer gets wrong.
        </p>
      </section>

      <section className="space-y-4" aria-labelledby="dark-heading">
        <h2 id="dark-heading" className="font-display text-title-md text-foreground">
          5 · Dark mode
        </h2>
        <p className="text-body-md text-muted-foreground">
          Dark mode is the <code className="font-mono">.dark</code> class on an ancestor, so any provider that
          writes a class works. One consequence worth knowing on day one: because the selector matches any
          ancestor, a wrapper can take a subtree from light to dark but <strong>cannot</strong> take one back.
          A light island on a dark page needs its own document.
        </p>
        <CodeBlock
          language="tsx"
          code={`<ThemeProvider attribute="class" defaultTheme="system" enableSystem>
  {children}
</ThemeProvider>`}
        />
      </section>

      <section className="space-y-4" aria-labelledby="rtl-heading">
        <h2 id="rtl-heading" className="font-display text-title-md text-foreground">
          6 · Right to left
        </h2>
        <p className="text-body-md text-muted-foreground">
          Set <code className="font-mono">dir</code> on the document and wrap the app in{" "}
          <code className="font-mono">KinetixDirectionProvider</code>. The provider is what carries direction into
          portalled overlays, which inherit nothing from the DOM position they were written in.
        </p>
        <p className="text-body-md text-muted-foreground">
          Note <code className="font-mono">side=&quot;end&quot;</code>. A Sheet&rsquo;s{" "}
          <code className="font-mono">left</code> and <code className="font-mono">right</code> sides are physical on
          purpose and its default is <code className="font-mono">right</code>, so the default opens on the same edge
          in both directions however the provider is set. <code className="font-mono">start</code> and{" "}
          <code className="font-mono">end</code> are the direction-relative pair, and they are what makes the
          demonstration below change edge when you switch it.
        </p>
        <CodeBlock
          language="tsx"
          code={`<KinetixDirectionProvider dir="rtl">
  <Sheet>
    <SheetTrigger asChild><Button variant="Outline">Open</Button></SheetTrigger>
    <SheetContent side="end">…</SheetContent>
  </Sheet>
</KinetixDirectionProvider>`}
        />
        <SegmentedControl value={dir} onValueChange={(value) => setDir(value as "ltr" | "rtl")}>
          <SegmentedControlItem value="ltr">LTR</SegmentedControlItem>
          <SegmentedControlItem value="rtl">RTL</SegmentedControlItem>
        </SegmentedControl>
        <KinetixDirectionProvider dir={dir}>
          <div dir={dir} className="rounded-lg border border-border p-4">
            <Sheet>
              <SheetTrigger asChild>
                <Button variant="Outline" data-kx-onboarding-sheet>
                  Open a Sheet in {dir.toUpperCase()}
                </Button>
              </SheetTrigger>
              <SheetContent side="end">
                <div className="space-y-2 p-2">
                  <p className="font-medium">This panel is portalled.</p>
                  <p className="text-body-sm text-muted-foreground">
                    It opens on the inline end — the right edge in LTR, the left in RTL — because{" "}
                    <code className="font-mono">side=&quot;end&quot;</code> is direction-relative and the provider told
                    the portal which direction it is in, not because of where the trigger sits in the DOM.
                  </p>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </KinetixDirectionProvider>
      </section>

      <section className="space-y-4" aria-labelledby="motion-heading">
        <h2 id="motion-heading" className="font-display text-title-md text-foreground">
          7 · Reduced motion
        </h2>
        <p className="text-body-md text-muted-foreground">
          Nothing to configure: components carry their own reduced-motion form, and a reader who asks for less
          motion still reaches the same final state. Open this accordion with the setting on and off — the panel
          arrives either way.
        </p>
        <Accordion type="single" collapsible>
          <AccordionItem value="one">
            <AccordionTrigger>What changes under reduced motion</AccordionTrigger>
            <AccordionContent>
              The transition, not the outcome. The contract records a reduced form per motion role; see the motion
              reference fixture for all eight roles and which of them are proven rather than observed.
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </section>

      <section className="space-y-4" aria-labelledby="facts-heading">
        <h2 id="facts-heading" className="font-display text-title-md text-foreground">
          What this page can prove
        </h2>
        <DescriptionList>
          <DescriptionListItem term="Read from this tree">
            Package names, versions, peer ranges and entry points; platform maturity and publication; the{" "}
            {facts.catalogueTotal} catalogue entries; {facts.tokenRoles} semantic token roles; the{" "}
            {facts.tokenStylesheets.length} token stylesheet subpaths, read from the tokens package&rsquo;s own export map.
          </DescriptionListItem>
          <DescriptionListItem term="Checked by test">
            Every symbol these snippets import is exported by the built library.
          </DescriptionListItem>
          <DescriptionListItem term="Not established here">
            That a registry carries these versions, that the install command succeeds in a clean project, or that
            a native package can be added at all.
          </DescriptionListItem>
        </DescriptionList>
      </section>
    </div>
  );
}
