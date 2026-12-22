"use client";

import * as React from "react";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  Checkbox,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
  Field,
  FieldControl,
  FieldDescription,
  FieldLabel,
  FieldMessage,
  Inform,
  Label,
  Progress,
  RadioGroup,
  RadioGroupItem,
  ResultState,
  SegmentedControl,
  SegmentedControlItem,
  Separator,
  Stepper,
  Textarea,
} from "@kinetixui/ui";
import { coverageOf, type DomainReach, type IntakeRegistry, type Selection } from "@/lib/fixtures/create-intake-coverage";

/**
 * The Create Studio intake experience, as an isolated development fixture.
 *
 * It is NOT wired to the generator, the exporter, the schema or the capability contract — those are
 * M5.56's, and this fixture must not touch them. What it owns is the experience: how a reader is asked
 * what they want to build, what they are told is possible before they commit, and what every failure
 * mode looks like.
 *
 * Two deliberate honesty rules, because a demo that overstates is worse than no demo:
 *
 *   1. Every figure on screen — industries, capabilities, platform coverage, what reaches what — is
 *      read from `discovery-index.json` and `components.manifest.json` by the server component above,
 *      never typed in here. An industry the registry cannot serve says so, in the registry's words.
 *   2. The generation run is a REHEARSAL and says so on screen. No model is called, nothing is paid
 *      for, no code is produced. Its outcome is chosen by the reader so that the partial, cancelled
 *      and failed states can be inspected at all — which is the only way to design them.
 */

const STEPS = [
  { label: "Describe", description: "What are you building?" },
  { label: "Industry", description: "Which domain" },
  { label: "Platforms", description: "Where it ships" },
  { label: "Requirements", description: "What it must do" },
  { label: "Review", description: "What we can build" },
];

/** Example prompts, each naming an industry the registry actually carries. */
const EXAMPLES = [
  {
    domain: "commerce",
    text: "A storefront with a product grid, a cart, and a checkout that takes a card and shows the order afterwards.",
  },
  {
    domain: "saas-admin",
    text: "An internal admin console: a table of accounts with filters, a detail panel, role changes, and an audit log.",
  },
  {
    domain: "education",
    text: "A course portal where a student sees enrolled courses, submits an assignment, and reads feedback.",
  },
];

type Outcome = "complete" | "partial" | "fail";
type RunState =
  | { phase: "idle" }
  | { phase: "running"; stage: number; outcome: Outcome }
  | { phase: "cancelled"; stage: number }
  | { phase: "done"; outcome: Outcome; built: number; total: number };

const STAGES = ["Reading the brief", "Resolving the industry", "Selecting components", "Composing pages", "Checking quality"];

export function CreateIntake({ registry, reach }: { registry: IntakeRegistry; reach: DomainReach }) {
  const [step, setStep] = React.useState(0);
  const [description, setDescription] = React.useState("");
  const [selection, setSelection] = React.useState<Selection>({ domain: null, capabilities: [], platforms: ["React"] });
  const [outcome, setOutcome] = React.useState<Outcome>("complete");
  const [run, setRun] = React.useState<RunState>({ phase: "idle" });
  const [touched, setTouched] = React.useState<Record<number, boolean>>({});

  const coverage = React.useMemo(() => coverageOf(registry, selection, reach), [registry, selection, reach]);
  const domain = registry.domains.find((entry) => entry.id === selection.domain) ?? null;

  // Validation is per step and only shown once the reader has tried to leave it, so the form does not
  // greet anyone with errors they have not had the chance to avoid.
  const errorFor = (index: number): string | null => {
    if (index === 0) {
      if (!description.trim()) return "Describe what you want to build, or pick one of the examples.";
      if (description.trim().length < 24) return "A few more words: this is what the industry and component choices are read against.";
      return null;
    }
    if (index === 1) return selection.domain ? null : "Choose an industry. Coverage cannot be established without one.";
    if (index === 2) return selection.platforms.length ? null : "Choose at least one platform.";
    if (index === 3) return selection.capabilities.length ? null : "Choose at least one requirement.";
    return null;
  };
  const error = touched[step] ? errorFor(step) : null;

  const advance = () => {
    if (errorFor(step)) { setTouched((prev) => ({ ...prev, [step]: true })); return; }
    setStep((current) => Math.min(STEPS.length - 1, current + 1));
  };

  // The rehearsal. An interval, cleared on cancel and on unmount, so a cancelled run genuinely stops
  // rather than finishing invisibly and reporting a result nobody asked for.
  React.useEffect(() => {
    if (run.phase !== "running") return;
    const timer = setInterval(() => {
      setRun((current) => {
        if (current.phase !== "running") return current;
        const next = current.stage + 1;
        if (next < STAGES.length) return { ...current, stage: next };
        const built = current.outcome === "complete" ? coverage.reachable.length : Math.floor(coverage.reachable.length / 2);
        return { phase: "done", outcome: current.outcome, built, total: coverage.reachable.length };
      });
    }, 420);
    return () => clearInterval(timer);
  }, [run.phase, coverage.reachable.length]);

  const start = () => setRun({ phase: "running", stage: 0, outcome });
  const cancel = () => setRun((current) => ({ phase: "cancelled", stage: current.phase === "running" ? current.stage : 0 }));

  const toggle = (key: "capabilities" | "platforms", id: string) =>
    setSelection((current) => ({
      ...current,
      [key]: current[key].includes(id) ? current[key].filter((entry) => entry !== id) : [...current[key], id],
    }));

  return (
    <div className="space-y-8" data-kx-intake-step={step} data-kx-intake-ready="">
      <Stepper steps={STEPS} current={step} className="overflow-x-auto" />

      {step === 0 && (
        <Card>
          <CardHeader>
            <h2 className="font-display text-title-sm font-semibold leading-none tracking-tight">Describe what you want to build</h2>
          </CardHeader>
          <CardContent className="space-y-5">
            <Field invalid={Boolean(error)}>
              <FieldLabel>In your own words</FieldLabel>
              <FieldControl>
                <Textarea
                  rows={5}
                  value={description}
                  placeholder="A booking flow for a clinic: patients pick a time, confirm, and get a reminder."
                  onChange={(event) => setDescription(event.currentTarget.value)}
                  data-kx-intake-description
                />
              </FieldControl>
              <FieldDescription>
                This is read against {registry.domains.length} industries and {registry.capabilities.length} capability
                groups. It is not sent anywhere: no model is called by this fixture.
              </FieldDescription>
              <FieldMessage>{error}</FieldMessage>
            </Field>
            <div className="space-y-2">
              <p className="text-label-md uppercase tracking-[0.08em] text-muted-foreground">Or start from an example</p>
              <div className="grid gap-2">
                {EXAMPLES.map((example) => (
                  <Button
                    key={example.domain}
                    variant="Outline"
                    className="h-auto justify-start whitespace-normal py-3 text-start"
                    onClick={() => {
                      setDescription(example.text);
                      setSelection((current) => ({ ...current, domain: example.domain }));
                      setTouched((prev) => ({ ...prev, 0: false }));
                    }}
                  >
                    <span>
                      <span className="block font-mono text-code text-muted-foreground">{example.domain}</span>
                      <span className="block text-body-sm">{example.text}</span>
                    </span>
                  </Button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {step === 1 && (
        <Card>
          <CardHeader>
            <h2 className="font-display text-title-sm font-semibold leading-none tracking-tight">Industry</h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <RadioGroup
              value={selection.domain ?? ""}
              onValueChange={(value) => setSelection((current) => ({ ...current, domain: value }))}
            >
              {registry.domains.map((entry) => (
                <div key={entry.id} className="flex items-start gap-3 rounded-lg border border-border/60 p-3">
                  <RadioGroupItem value={entry.id} id={`domain-${entry.id}`} className="mt-1" />
                  <div className="min-w-0 flex-1">
                    <Label htmlFor={`domain-${entry.id}`} className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{entry.title}</span>
                      {entry.page ? (
                        <Badge variant="default">published page</Badge>
                      ) : (
                        <Badge variant="outline">no page yet</Badge>
                      )}
                      <span className="font-mono text-code text-muted-foreground">
                        {entry.componentCount} components · {entry.blockCount} blocks
                      </span>
                    </Label>
                    {entry.unmet.length ? (
                      <p className="mt-1 text-body-sm text-muted-foreground">
                        Not published because: {entry.unmet.join("; ")}
                      </p>
                    ) : null}
                  </div>
                </div>
              ))}
            </RadioGroup>
            {error ? <Inform variant="error">{error}</Inform> : null}
          </CardContent>
        </Card>
      )}

      {step === 2 && (
        <Card>
          <CardHeader>
            <h2 className="font-display text-title-sm font-semibold leading-none tracking-tight">Platforms</h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-body-sm text-muted-foreground">
              Coverage is counted from the {registry.catalogueTotal} catalogue entries. Maturity and publication are
              separate claims and are shown separately, because a platform can be stable and still have no package
              anyone can install.
            </p>
            <div className="grid gap-3">
              {registry.platforms.map((platform) => (
                <div key={platform.id} className="flex items-start gap-3 rounded-lg border border-border/60 p-3">
                  <Checkbox
                    id={`platform-${platform.id}`}
                    checked={selection.platforms.includes(platform.id)}
                    onCheckedChange={() => toggle("platforms", platform.id)}
                    className="mt-1"
                  />
                  <div className="min-w-0 flex-1">
                    <Label htmlFor={`platform-${platform.id}`} className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{platform.label}</span>
                      <Badge variant={platform.maturity === "stable" ? "default" : "outline"}>{platform.maturity}</Badge>
                      <Badge variant={platform.published ? "default" : "destructive"}>
                        {platform.published ? "published" : "not published"}
                      </Badge>
                    </Label>
                    <p className="mt-1 font-mono text-code text-muted-foreground">
                      {platform.covers} of {registry.catalogueTotal} entries
                      {platform.packageName ? ` · ${platform.packageName}` : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            {error ? <Inform variant="error">{error}</Inform> : null}
          </CardContent>
        </Card>
      )}

      {step === 3 && (
        <Card>
          <CardHeader>
            <h2 className="font-display text-title-sm font-semibold leading-none tracking-tight">Requirements</h2>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {registry.capabilities.map((capability) => (
                <div key={capability.id} className="flex items-start gap-3 rounded-lg border border-border/60 p-3">
                  <Checkbox
                    id={`capability-${capability.id}`}
                    checked={selection.capabilities.includes(capability.id)}
                    onCheckedChange={() => toggle("capabilities", capability.id)}
                    className="mt-1"
                  />
                  <div className="min-w-0 flex-1">
                    <Label htmlFor={`capability-${capability.id}`} className="font-medium">
                      {capability.title}
                    </Label>
                    <p className="mt-1 text-body-sm text-muted-foreground">{capability.summary}</p>
                  </div>
                </div>
              ))}
            </div>
            {error ? <Inform variant="error">{error}</Inform> : null}
          </CardContent>
        </Card>
      )}

      {step === 4 && (
        <div className="space-y-6" data-kx-intake-review>
          <Discovery coverage={coverage} domain={domain?.title ?? null} />
          <Card>
            <CardHeader>
              <h2 className="font-display text-title-sm font-semibold leading-none tracking-tight">Generate</h2>
            </CardHeader>
            <CardContent className="space-y-4">
              <Inform variant="warning">
                This is a UX rehearsal, not a generation. No model is called, nothing is paid for, and no code is
                produced. Choose an outcome so the partial, cancelled and failed states can be inspected.
              </Inform>
              <div className="space-y-2">
                <p className="text-label-md uppercase tracking-[0.08em] text-muted-foreground">Rehearsed outcome</p>
                <SegmentedControl value={outcome} onValueChange={(value) => setOutcome(value as Outcome)}>
                  <SegmentedControlItem value="complete">Complete</SegmentedControlItem>
                  <SegmentedControlItem value="partial">Partial</SegmentedControlItem>
                  <SegmentedControlItem value="fail">Fails</SegmentedControlItem>
                </SegmentedControl>
              </div>
              <Run state={run} onStart={start} onCancel={cancel} coverage={coverage} />
            </CardContent>
          </Card>
        </div>
      )}

      <Separator />
      <div className="flex items-center justify-between gap-3">
        <Button variant="Ghost" disabled={step === 0} onClick={() => setStep((current) => Math.max(0, current - 1))}>
          Back
        </Button>
        <p className="font-mono text-code text-muted-foreground">
          Step {step + 1} of {STEPS.length}
        </p>
        <Button disabled={step === STEPS.length - 1} onClick={advance} data-kx-intake-next>
          Continue
        </Button>
      </div>
    </div>
  );
}

function Discovery({
  coverage,
  domain,
}: {
  coverage: ReturnType<typeof coverageOf>;
  domain: string | null;
}) {
  const nothing = !coverage.reachable.length && !coverage.unsupported.length;
  return (
    <Card>
      <CardHeader>
        <h2 className="font-display text-title-sm font-semibold leading-none tracking-tight">
          What we can build{domain ? ` for ${domain}` : ""}
        </h2>
      </CardHeader>
      <CardContent className="space-y-5">
        {nothing ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>Nothing to show yet</EmptyTitle>
              <EmptyDescription>
                Choose an industry and at least one requirement. This panel only ever reports what the catalogue
                actually carries, so an empty choice gives an empty answer rather than an encouraging one.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : null}

        {coverage.reachable.length ? (
          <div>
            <p className="text-label-md uppercase tracking-[0.08em] text-muted-foreground">
              Covered ({coverage.reachable.length})
            </p>
            <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2">
              {coverage.reachable.map((entry) => (
                <li key={entry.capability.id} className="rounded-lg border border-border/60 p-3">
                  <p className="font-medium">{entry.capability.title}</p>
                  <p className="mt-1 font-mono text-code text-muted-foreground">
                    {entry.componentCount} components · {entry.blockCount} blocks carry both this and the industry
                  </p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {coverage.unsupported.length ? (
          <div>
            <p className="text-label-md uppercase tracking-[0.08em] text-destructive">
              Not supported ({coverage.unsupported.length})
            </p>
            <ul className="mt-2 space-y-2">
              {coverage.unsupported.map((entry) => (
                <li key={entry.capability} className="rounded-lg border border-destructive/40 p-3">
                  <p className="font-medium">{entry.capability}</p>
                  <p className="mt-1 text-body-sm text-muted-foreground">{entry.reason}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {coverage.platformCaveats.length ? (
          <div>
            <p className="text-label-md uppercase tracking-[0.08em] text-muted-foreground">
              Platform caveats ({coverage.platformCaveats.length})
            </p>
            <ul className="mt-2 space-y-2">
              {coverage.platformCaveats.map((entry) => (
                <li key={`${entry.platform}-${entry.reason}`} className="text-body-sm text-muted-foreground">
                  <span className="font-medium text-foreground">{entry.platform}</span> — {entry.reason}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {coverage.workflows.length ? (
          <p className="text-body-sm text-muted-foreground">
            Declared workflows for this industry:{" "}
            {coverage.workflows.map((workflow) => `${workflow.id} (${workflow.stages} stages)`).join(", ")}.
          </p>
        ) : (
          <p className="text-body-sm text-muted-foreground">
            This industry declares no workflow. A workflow is necessary but not sufficient for a published page, so
            its absence is a real gap and not a presentation detail.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Run({
  state,
  onStart,
  onCancel,
  coverage,
}: {
  state: RunState;
  onStart: () => void;
  onCancel: () => void;
  coverage: ReturnType<typeof coverageOf>;
}) {
  if (state.phase === "idle") {
    return (
      <Button onClick={onStart} disabled={!coverage.reachable.length} data-kx-intake-start>
        {coverage.reachable.length ? "Rehearse generation" : "Nothing covered to rehearse"}
      </Button>
    );
  }
  if (state.phase === "running") {
    const value = Math.round(((state.stage + 1) / STAGES.length) * 100);
    return (
      <div className="space-y-3" data-kx-intake-running>
        <p aria-live="polite" className="text-body-sm">
          {STAGES[state.stage]} — step {state.stage + 1} of {STAGES.length}
        </p>
        <Progress value={value} />
        <Button variant="Outline" onClick={onCancel} data-kx-intake-cancel>
          Cancel
        </Button>
      </div>
    );
  }
  if (state.phase === "cancelled") {
    return (
      <ResultState
        align="start"
        announce
        status="info"
        title="Cancelled"
        description={`Stopped at "${STAGES[state.stage]}". Nothing was kept, because nothing was produced.`}
        primaryAction={<Button onClick={onStart}>Start again</Button>}
      />
    );
  }
  if (state.outcome === "fail") {
    return (
      <ResultState
        align="start"
        announce
        status="error"
        title="The rehearsal failed"
        description="A rehearsed failure, so the retry path can be inspected. A real failure here would name the stage and keep the brief."
        primaryAction={<Button onClick={onStart} data-kx-intake-retry>Retry</Button>}
      />
    );
  }
  if (state.outcome === "partial") {
    return (
      <ResultState
        align="start"
        announce
        status="partial"
        title={`${state.built} of ${state.total} covered requirements built`}
        description="A partial result is kept, not discarded: the reader can open what exists and retry the rest."
        primaryAction={<Button onClick={onStart}>Retry the rest</Button>}
        secondaryAction={
          <Button variant="Outline" asChild>
            <a href="/fixtures/create-studio/workspace">Open what was built</a>
          </Button>
        }
      />
    );
  }
  return (
    <ResultState
      align="start"
      announce
      status="success"
      title={`${state.built} of ${state.total} covered requirements built`}
      description="Rehearsed only. No code was produced and nothing is claimed to build."
      primaryAction={
        <Button asChild>
          <a href="/fixtures/create-studio/workspace">Open the workspace</a>
        </Button>
      }
    />
  );
}
