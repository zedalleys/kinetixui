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
  CardTitle,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Progress,
  SegmentedControl,
  SegmentedControlItem,
  Slider,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@kinetixui/ui";
import type { MotionReference, MotionRole } from "@/lib/fixtures/motion-source";

/**
 * The motion reference: every role the contract declares, with a live specimen where one exists.
 *
 * ── The claim this page is careful not to make ───────────────────────────
 *
 * `status` is printed as the contract states it and is never rephrased. The contract separates `proven`
 * from `observed`, and that separation is a decision: `selection-indicator` is `observed` because this
 * repository promotes a role on a SECOND platform consuming it, and no other platform has a travelling
 * indicator yet. Calling that "verified motion" would make a claim the repository has withheld on
 * purpose, so the badge below says the contract's word and a legend explains what each word means.
 *
 * Deviations are printed with their reasons, because a deviation is the part of a motion story a
 * document is most tempted to drop. Tabs' `fluid` preset travels on `standard` rather than the role's
 * `emphasized`, measured against a reference clip; a page that showed `fluid` under the role's declared
 * easing would be describing motion the reader is not seeing.
 *
 * ── Reduced motion ───────────────────────────────────────────────────────
 *
 * Reported, never switched. `prefers-reduced-motion` is a media query, so nothing on the page can turn
 * it on, and a button that claimed to would be the worst kind of documentation — a reader would believe
 * they had tested it. What the page shows instead is the reader's own setting, each role's declared
 * reduced form, and the contract's sentence for what that form means.
 *
 * ── Specimens ────────────────────────────────────────────────────────────
 *
 * A role gets a live specimen only where this repository already has a React consumer of it; the
 * contract names them. A role with no React consumer is documented from the contract and says so,
 * rather than being illustrated with something that merely looks similar.
 */

const MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function usePrefersReducedMotion() {
  return React.useSyncExternalStore(
    (onChange) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const query = window.matchMedia(MOTION_QUERY);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia?.(MOTION_QUERY).matches ?? false,
    () => false,
  );
}

const STATUS_MEANING: Record<string, string> = {
  proven: "A gate measures rendered behaviour for this role, and at least two platforms consume it.",
  observed:
    "A gate measures it on the platform that has it, but the contract withholds `proven` until a second platform consumes the role.",
};

/* ── specimens, one per role that has a React consumer ─────────────────── */

function DisclosureSpecimen() {
  return (
    <Accordion type="single" collapsible className="w-full max-w-md">
      <AccordionItem value="one">
        <AccordionTrigger>What does the height animate from?</AccordionTrigger>
        <AccordionContent>
          A measured height, not a guess: open and close this and the panel travels its own content
          height. The chevron rotates on the same tier.
        </AccordionContent>
      </AccordionItem>
      <AccordionItem value="two">
        <AccordionTrigger>And under reduced motion?</AccordionTrigger>
        <AccordionContent>
          The panel is open with no interpolation. The state is never lost — only the travel.
        </AccordionContent>
      </AccordionItem>
    </Accordion>
  );
}

function IndicatorSpecimen() {
  const [motion, setMotion] = React.useState<"classic" | "fluid" | "none">("classic");
  return (
    <div className="w-full space-y-4">
      <SegmentedControl value={motion} onValueChange={(value) => value && setMotion(value as typeof motion)}>
        <SegmentedControlItem value="classic">classic</SegmentedControlItem>
        <SegmentedControlItem value="fluid">fluid</SegmentedControlItem>
        <SegmentedControlItem value="none">none</SegmentedControlItem>
      </SegmentedControl>
      <Tabs defaultValue="a" className="w-full">
        <TabsList motion={motion}>
          <TabsTrigger value="a">Overview</TabsTrigger>
          <TabsTrigger value="b">Activity</TabsTrigger>
          <TabsTrigger value="c">Settings</TabsTrigger>
        </TabsList>
        <TabsContent value="a" className="text-body-sm text-muted-foreground">
          Move between tabs with the arrow keys and watch the bar, not the label.
        </TabsContent>
        <TabsContent value="b" className="text-body-sm text-muted-foreground">
          `fluid` holds the trailing edge back a whole tier, so the bar stretches and settles.
        </TabsContent>
        <TabsContent value="c" className="text-body-sm text-muted-foreground">
          `none` removes the travel; the bar is simply where the selected tab is.
        </TabsContent>
      </Tabs>
    </div>
  );
}

function OverlaySpecimen() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="Outline">Open popover</Button>
      </PopoverTrigger>
      <PopoverContent>
        <p className="text-body-sm">
          An overlay enters on the enter curve and leaves on the exit curve. Press Escape to see the exit.
        </p>
      </PopoverContent>
    </Popover>
  );
}

function SelectionControlSpecimen() {
  const [on, setOn] = React.useState(false);
  return (
    <div className="flex items-center gap-3">
      <Switch id="motion-switch" checked={on} onCheckedChange={(value) => setOn(Boolean(value))} />
      <label htmlFor="motion-switch" className="text-body-md text-foreground">
        The thumb travels; the state changes at once
      </label>
    </div>
  );
}

function LoopSpecimen() {
  const [value, setValue] = React.useState(35);
  return (
    <div className="w-full max-w-sm space-y-3">
      <Progress value={value} aria-label="Example progress" />
      <Slider
        value={[value]}
        min={0}
        max={100}
        step={1}
        onValueChange={([next]) => setValue(next)}
        aria-label="Move the progress value"
      />
      <p className="text-body-sm text-muted-foreground">
        The stroke interpolates to the value you set. Progress is determinate here — the loop role is
        about indeterminate motion, which rests rather than shortens.
      </p>
    </div>
  );
}

const SPECIMENS: Record<string, () => React.ReactElement> = {
  disclosure: DisclosureSpecimen,
  "selection-indicator": IndicatorSpecimen,
  overlay: OverlaySpecimen,
  "selection-control": SelectionControlSpecimen,
  loop: LoopSpecimen,
};

/* ── the page ──────────────────────────────────────────────────────────── */

function RoleCard({
  role,
  tiers,
  easings,
  reducedForms,
}: {
  role: MotionRole;
  tiers: MotionReference["tiers"];
  easings: MotionReference["easings"];
  reducedForms: Record<string, string>;
}) {
  const Specimen = SPECIMENS[role.id];
  const tierOf = (id: string) => tiers.find((tier) => tier.id === id);
  const easingOf = (id: string) => easings.find((easing) => easing.id === id);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-3">
          <CardTitle className="font-mono text-title-sm">{role.id}</CardTitle>
          <Badge variant={role.status === "proven" ? "default" : "outline"}>{role.status}</Badge>
          {role.deviations.length ? (
            <Badge variant="destructive">
              {role.deviations.length} deviation{role.deviations.length === 1 ? "" : "s"}
            </Badge>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        <dl className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-3 sm:grid-cols-2">
          <div>
            <dt className="text-label-md uppercase tracking-[0.08em] text-muted-foreground">Duration</dt>
            <dd className="mt-1 space-y-1">
              {role.duration.map((id) => (
                <p key={id} className="font-mono text-code">
                  {id} = {tierOf(id)?.value ?? "—"}
                </p>
              ))}
            </dd>
          </div>
          <div>
            <dt className="text-label-md uppercase tracking-[0.08em] text-muted-foreground">Easing</dt>
            <dd className="mt-1 space-y-1">
              {role.easing.map((id) => (
                <p key={id} className="font-mono text-code">
                  {id} = {easingOf(id)?.css ?? "—"}
                </p>
              ))}
            </dd>
          </div>
          <div>
            <dt className="text-label-md uppercase tracking-[0.08em] text-muted-foreground">
              Property animated
            </dt>
            <dd className="mt-1 space-y-1">
              {role.properties.map((property) => (
                <p key={property} className="font-mono text-code">
                  {property}
                </p>
              ))}
            </dd>
          </div>
          <div>
            <dt className="text-label-md uppercase tracking-[0.08em] text-muted-foreground">
              Reduced motion
            </dt>
            <dd className="mt-1">
              <p className="font-mono text-code">{role.reducedForm}</p>
              <p className="mt-1 text-body-sm text-muted-foreground">
                {reducedForms[role.reducedForm] ?? "The contract states no sentence for this form."}
              </p>
            </dd>
          </div>
        </dl>

        {Specimen ? (
          <div className="rounded-lg border border-border bg-muted/20 p-4">
            <p className="mb-3 text-label-md uppercase tracking-[0.08em] text-muted-foreground">
              Live specimen
            </p>
            <Specimen />
          </div>
        ) : (
          <div className="rounded-lg border border-border bg-muted/20 p-4">
            <p className="text-body-sm text-muted-foreground">
              No live specimen. This role has{" "}
              {role.consumers.filter((consumer) => consumer.platform === "react").length
                ? "a React consumer, but no specimen is registered here yet"
                : "no React consumer in this repository"}
              , and illustrating it with something that merely looks similar would be describing motion
              this page is not showing.
            </p>
          </div>
        )}

        {role.note ? (
          <div>
            <p className="text-label-md uppercase tracking-[0.08em] text-muted-foreground">
              The contract&rsquo;s note
            </p>
            <p className="mt-1 max-w-3xl text-body-sm text-muted-foreground">{role.note}</p>
          </div>
        ) : null}

        {role.deviations.map((deviation) => (
          <div key={`${deviation.platform}-${deviation.uses}`} className="rounded-lg border border-destructive/40 p-4">
            <p className="text-label-md uppercase tracking-[0.08em] text-destructive">
              Deviation — {deviation.platform}
            </p>
            <p className="mt-1 font-mono text-code">{deviation.uses}</p>
            <p className="mt-2 max-w-3xl text-body-sm text-muted-foreground">{deviation.reason}</p>
          </div>
        ))}

        <div className="grid grid-cols-[minmax(0,1fr)] gap-x-6 gap-y-3 sm:grid-cols-2">
          <div>
            <p className="text-label-md uppercase tracking-[0.08em] text-muted-foreground">
              Consumers ({role.consumers.length})
            </p>
            <ul className="mt-1 space-y-1">
              {role.consumers.map((consumer) => (
                <li key={consumer.platform} className="break-all font-mono text-[0.6875rem] text-muted-foreground">
                  {consumer.platform} — {consumer.file}
                </li>
              ))}
              {role.consumers.length ? null : (
                <li className="text-body-sm text-muted-foreground">None declared.</li>
              )}
            </ul>
          </div>
          <div>
            <p className="text-label-md uppercase tracking-[0.08em] text-muted-foreground">
              Evidence ({role.evidence.length})
            </p>
            <ul className="mt-1 space-y-1">
              {role.evidence.map((item) => (
                <li key={item} className="break-all font-mono text-[0.6875rem] text-muted-foreground">
                  {item}
                </li>
              ))}
              {role.evidence.length ? null : (
                <li className="text-body-sm text-muted-foreground">
                  No gate is named for this role. That is the contract&rsquo;s statement, not an omission here.
                </li>
              )}
            </ul>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function MotionReferencePage({ reference }: { reference: MotionReference }) {
  const reducedMotion = usePrefersReducedMotion();
  const proven = reference.roles.filter((role) => role.status === "proven").length;
  const deviations = reference.roles.reduce((sum, role) => sum + role.deviations.length, 0);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6">
      <header className="max-w-3xl">
        <Badge variant="outline">Development fixture</Badge>
        <h1 className="mt-4 font-display text-display-md text-foreground">Motion reference</h1>
        <p className="mt-3 text-body-lg text-muted-foreground">
          {reference.roles.length} motion roles, read from <code>tokens/contracts/motion.json</code> —{" "}
          {proven} the contract calls <strong>proven</strong>, {reference.roles.length - proven} it calls{" "}
          <strong>observed</strong>, and {deviations} declared deviation
          {deviations === 1 ? "" : "s"}. Each role shows what triggers it, the property it animates, its
          duration and easing resolved to values, its reduced-motion form, the platforms that consume it
          and the gates that are its evidence.
        </p>
        <p className="mt-3 text-body-md text-muted-foreground">
          Every word of that comes from the contract. Nothing here promotes a role&rsquo;s status, and a
          role with no gate says so.
        </p>
      </header>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {Object.entries(STATUS_MEANING).map(([status, meaning]) => (
          <div key={status} className="rounded-lg border border-border p-4">
            <Badge variant={status === "proven" ? "default" : "outline"}>{status}</Badge>
            <p className="mt-2 text-body-sm text-muted-foreground">{meaning}</p>
          </div>
        ))}
      </div>

      <div className="mt-6 rounded-lg border border-border bg-muted/40 p-4">
        <p className="text-body-md text-foreground">
          Your reduced-motion setting: <strong>{reducedMotion ? "on" : "off"}</strong>
        </p>
        <p className="mt-1 max-w-3xl text-body-sm text-muted-foreground">
          Reported, not switchable. The contract is <code>prefers-reduced-motion</code>, a media query, and
          nothing on a page can turn one on — a control here could only let you believe you had tested it.
          Change it in your system settings and every specimen below follows.
        </p>
      </div>

      <section className="mt-10">
        <h2 className="font-display text-title-md text-foreground">Tiers and curves</h2>
        <p className="mt-1 max-w-3xl text-body-md text-muted-foreground">
          The values the roles above are composed from. Each curve is drawn from its own control points.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div className="rounded-lg border border-border p-4">
            {reference.tiers.map((tier) => (
              <div key={tier.id} className="border-b border-border/60 py-2 last:border-0">
                <p className="font-mono text-code">
                  {tier.id} = {tier.value}
                </p>
                {tier.description ? (
                  <p className="mt-0.5 text-body-sm text-muted-foreground">{tier.description}</p>
                ) : null}
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-border p-4">
            {reference.easings.map((easing) => (
              <div key={easing.id} className="border-b border-border/60 py-2 last:border-0">
                <p className="font-mono text-code">{easing.id}</p>
                <p className="break-all font-mono text-[0.6875rem] text-muted-foreground">
                  {easing.css ?? JSON.stringify(easing.raw)}
                </p>
                {easing.description ? (
                  <p className="mt-0.5 text-body-sm text-muted-foreground">{easing.description}</p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mt-10 space-y-6">
        <h2 className="font-display text-title-md text-foreground">Roles</h2>
        {reference.roles.map((role) => (
          <RoleCard
            key={role.id}
            role={role}
            tiers={reference.tiers}
            easings={reference.easings}
            reducedForms={reference.reducedForms}
          />
        ))}
      </section>

      <section className="mt-10">
        <h2 className="font-display text-title-md text-foreground">Deliberately not tokenised</h2>
        <p className="mt-1 max-w-3xl text-body-md text-muted-foreground">
          The contract records these as decisions, not gaps. Printed here because a motion document that
          listed only what exists would read as though nothing had been left out on purpose.
        </p>
        <div className="mt-4 rounded-lg border border-border p-4">
          {Object.entries(reference.untokenised).map(([dimension, reason]) => (
            <div key={dimension} className="border-b border-border/60 py-2 last:border-0">
              <p className="font-mono text-code">{dimension}</p>
              <p className="mt-0.5 max-w-3xl text-body-sm text-muted-foreground">
                {typeof reason === "string" ? reason : JSON.stringify(reason)}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
