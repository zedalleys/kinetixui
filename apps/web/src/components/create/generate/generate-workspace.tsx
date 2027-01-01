"use client";

import * as React from "react";
import { Button, Input, Label, Switch, Textarea } from "@kinetixui/ui";
import { Check, Copy, RotateCcw, X } from "lucide-react";
import { SectionHead } from "@/components/section-head";
import { createExportSession, reasonOf } from "@/lib/create-export/session";
import type { RunOutcome } from "@/lib/create-export/run";
import { DocumentView } from "./document-view";

/**
 * generate-workspace.tsx — the development-only preview of the whole generation workflow.
 *
 * It is a window onto the pipeline, not a second editor: nothing here moves a node, and the only
 * input is the description and the requirements a reader wants checked. The frozen editor routes are
 * untouched, this page adds no hero, no new colour and no new route to the sitemap, and it is 404 in
 * any build that is not an explicitly enabled local development server.
 *
 * Cancellation, timeouts, repeated runs and a late response that must not overwrite a newer result
 * are NOT re-implemented here: `ExportSession` already does all four and `lifecycle.test.ts` covers
 * them. This component owns only what a reader sees.
 */

const EXAMPLES = [
  "A healthcare appointment workspace: upcoming visits, patient records and a reminder notice",
  "A commerce storefront checkout: an order summary, a price breakdown and a confirmation code",
  "An education learning dashboard: course progress, assignment status and a class roster",
  "An agriculture monitoring dashboard: sensor readings, irrigation state and a frost warning",
  "An enterprise administration workspace: usage metrics, feature switches and an audit notice",
] as const;

type Capability = {
  summary: string;
  source: string;
  components: { ref: string; label: string }[];
  layouts: { ref: string; label: string }[];
  blocks: { id: string; status: string; composedOf: string[]; notes: string[] }[];
  interactions: { supported: string[]; reason: string };
  platforms: { target: string; emitted: boolean; reason: string }[];
  unsupported: { subject: string; reason: string }[];
  domains: { id: string; title: string; workflows: number; ships: boolean }[];
};

type Outcome = RunOutcome & { discovery?: { domain: string | null; workflows: string[]; cited: string[]; preferred: string[] } };

/**
 * Whose result is on screen.
 *
 * The sections below render from `outcome`, which deliberately survives a cancellation, a failure
 * and a timeout so a reader does not lose an application they already have. That preservation is
 * only honest if the screen also says the result belongs to the EARLIER request: measured before
 * this, an older successful export and a current one rendered identically, so a reader whose newest
 * request had failed read the previous application as the answer to the brief they had just sent.
 *
 * `phase.kind === "done"` is the ONLY state in which the result below belongs to the newest request.
 * Every other phase that can coexist with a result — running, cancelled, timed-out, failed, no-app —
 * means a newer request exists and did not produce it. The standing is therefore derived from the phase
 * rather than held as a second piece of state, which could drift out of step with it.
 *
 * What it says about the result comes from what was generated: `source`, `status` and `removed`. It
 * does not read `support`, which classifies the requirements as they were written: a run can export
 * every part and still have requirements the contract only partly covers.
 *
 * Deliberately NOT a live region. The run's own `role="status"` and `role="alert"` already announce
 * each disposition once; this is a persistent label on the result, and a persistent label inside a
 * live region is re-announced every time anything near it changes.
 */
function OutcomeStanding({ outcome, phase }: { outcome: Outcome; phase: Phase }) {
  const newest =
    phase.kind === "running" ? "is still running and has not finished"
      : phase.kind === "cancelled" ? "was cancelled"
        : phase.kind === "timed-out" ? "timed out"
          : phase.kind === "failed" ? "failed"
            : phase.kind === "no-app" ? "did not produce an app to export"
              : undefined;
  // The same test the React source section uses to decide whether there is any source to show.
  const hasApp = !!outcome.source;
  const partial = hasApp && outcome.status === "partially-supported";

  if (!newest) {
    const removed = outcome.removed?.length ?? 0;
    return (
      <p
        data-testid="generate-outcome-standing"
        className="rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground"
      >
        {hasApp ? (
          <>
            Showing request <span className="font-mono text-foreground">{outcome.requestId}</span> — the
            result of your most recent request.
            {partial ? ` It is a partial result: ${removed === 0 ? "some parts could not be built and were" : removed === 1 ? "1 part could not be built and was" : `${removed} parts could not be built and were`} removed.` : ""}
          </>
        ) : (
          <>
            Your most recent request, <span className="font-mono text-foreground">{outcome.requestId}</span>, did
            not produce an app to export.
          </>
        )}
      </p>
    );
  }

  return (
    <p
      data-testid="generate-outcome-provenance"
      className="rounded-lg border border-amber-500/40 bg-amber-500/5 px-3 py-2 text-xs text-foreground"
    >
      Showing the result of an earlier request (
      <span className="font-mono">{outcome.requestId}</span>). Your most recent request {newest}, so
      what follows is not its result.
      {partial ? " That earlier result was partial." : ""}
      {hasApp ? " It is kept so you do not lose it." : " That earlier request did not produce an app to export."}
    </p>
  );
}

/**
 * The phase is what the RUN is doing; the outcome below is the last run that produced something.
 * They are separate state on purpose: holding the outcome inside the phase meant a cancellation or
 * a failure replaced it, so the screen went blank under a message promising the previous result was
 * still there. A cancelled run has changed nothing, so it must take nothing away.
 */
type Phase =
  | { kind: "idle" }
  | { kind: "running" }
  | { kind: "done"; status: string }
  | { kind: "cancelled" }
  | { kind: "timed-out" }
  | { kind: "failed"; message: string }
  /**
   * The run completed without an app while an earlier app is on screen. The earlier app stays, so the
   * newer request's id and reason live here rather than in the outcome: the two never share a place.
   */
  | { kind: "no-app"; requestId: string; reasons: { code: string; message?: string }[] };

/**
 * One clipboard implementation for every source panel, and one live region for all of them — the
 * shape `create-export.tsx` settled on ("One clipboard implementation, shared by the code and the
 * command"). Three panels can be on screen at once here, so three copy states and three live
 * regions would be three things to keep in step. A withheld clipboard is said out loud rather than
 * swallowed, because a Copy press that silently does nothing is the worst of the three outcomes.
 */
function useClipboard() {
  const [state, setState] = React.useState<{ what: string; ok: boolean } | undefined>();
  const timer = React.useRef<number | undefined>(undefined);
  React.useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  const copy = React.useCallback(async (what: string, text: string) => {
    if (timer.current) window.clearTimeout(timer.current);
    try {
      await navigator.clipboard.writeText(text);
      setState({ what, ok: true });
    } catch {
      setState({ what, ok: false });
    }
    timer.current = window.setTimeout(() => setState(undefined), 4000);
  }, []);
  return { state, copy };
}

/** Does this body carry the fields the sections below read? Checked once, at the boundary. */
function isOutcome(value: unknown): value is Outcome {
  const candidate = value as Partial<Outcome> | null;
  return !!candidate
    && typeof candidate.status === "string"
    && Array.isArray(candidate.stages)
    && Array.isArray(candidate.requirements)
    && Array.isArray(candidate.diagnostics);
}

/** The shared scrollable-source region: focusable and named, with a Copy button beside it. */
function SourcePanel({ label, filename, text, clipboard }: { label: string; filename: string; text: string; clipboard: ReturnType<typeof useClipboard> }) {
  const copied = clipboard.state?.what === filename && clipboard.state.ok;
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-xs text-muted-foreground">{filename}</p>
        <Button size="sm" variant="Outline" onClick={() => clipboard.copy(filename, text)} disabled={!text}>
          {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
          Copy {filename}
        </Button>
      </div>
      <div
        role="group"
        aria-label={label}
        tabIndex={0}
        className="mt-3 max-h-[28rem] min-h-0 overflow-auto rounded-lg border border-border bg-muted/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <pre className="w-max min-w-full p-4 font-mono text-xs leading-relaxed text-foreground">
          <code>{text}</code>
        </pre>
      </div>
    </div>
  );
}

export function GenerateWorkspace() {
  const [brief, setBrief] = React.useState("");
  const [requirementText, setRequirementText] = React.useState("");
  const [domain, setDomain] = React.useState("");
  const [partial, setPartial] = React.useState(true);
  const [capability, setCapability] = React.useState<Capability | undefined>();
  const [capabilityError, setCapabilityError] = React.useState("");
  const [phase, setPhase] = React.useState<Phase>({ kind: "idle" });
  const [outcome, setOutcome] = React.useState<Outcome | undefined>();
  const clipboard = useClipboard();
  const session = React.useRef(createExportSession());
  const cancelRef = React.useRef<HTMLButtonElement | null>(null);
  const retryRef = React.useRef<HTMLButtonElement | null>(null);
  const abort = React.useRef<AbortController | undefined>(undefined);
  /** The last description that was actually run, so Retry repeats the run and not the typing. */
  const lastRun = React.useRef<{ brief: string; requirements: string[]; domain: string } | undefined>(undefined);

  React.useEffect(() => {
    let live = true;
    fetch("/api/create-generate", { headers: { accept: "application/json" } })
      .then(async (response) => {
        const body = await response.json();
        if (!live) return;
        if (!response.ok) setCapabilityError(String(body.message ?? "The local preview is not configured."));
        else setCapability(body as Capability);
      })
      // `String((error as Error).message)` was "undefined" for anything thrown that is not an Error
      // — and the EMPTY STRING for a rejection carrying a status body, which the paragraph below
      // treats as no error at all, so a 502 between the browser and the dev server was swallowed
      // whole. `reasonOf` is the generation run's own helper, so there is one place this reasoning
      // lives rather than two.
      .catch((error: unknown) => { if (live) setCapabilityError(reasonOf(error)); });
    return () => { live = false; };
  }, []);

  // Disposal. The capability request above is only ignored on unmount, which is right for a GET
  // that is nearly done by then; a generation run is a POST that can have minutes left, so leaving
  // it open is work the server keeps doing for no one — and its continuation would call setState on
  // a component that is gone. Aborting the controller settles the run as `cancelled` through the
  // same path a Cancel press uses, so unmount needs no disposition of its own.
  React.useEffect(() => () => { abort.current?.abort(); }, []);

  const requirements = React.useMemo(
    () => requirementText.split("\n").map((line) => line.trim()).filter(Boolean),
    [requirementText],
  );

  const run = React.useCallback(async (request: { brief: string; requirements: string[]; domain: string }) => {
    lastRun.current = request;
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    setPhase({ kind: "running" });

    const settled = await session.current.submit(
      async ({ signal }) => {
        const response = await fetch("/api/create-generate", {
          method: "POST",
          signal,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ brief: request.brief, requirements: request.requirements, domain: request.domain || undefined, mode: partial ? "partial" : "strict" }),
        });
        const body = await response.json();
        if (!response.ok) throw new Error(String(body.message ?? `The run failed (${response.status}).`));
        return body as never;
      },
      { signal: controller.signal, timeoutMs: 120_000 },
    );

    // Each disposition is reported as itself. A cancellation is not a failure and a timeout is not a
    // cancellation, which is the distinction `session.ts` exists to keep.
    // Cancel is unmounted the moment the run settles, so a keyboard user standing on it would lose
    // focus to the body. `pending-command.tsx` moves focus to the row's new first button for the
    // same reason; here that is Retry.
    const refocus = () => {
      if (document.activeElement !== cancelRef.current) return;
      window.requestAnimationFrame(() => retryRef.current?.focus());
    };
    refocus();
    if (settled.disposition === "cancelled") return setPhase({ kind: "cancelled" });
    if (settled.disposition === "timed-out") return setPhase({ kind: "timed-out" });
    if (settled.disposition === "failed") return setPhase({ kind: "failed", message: settled.error ?? "The run failed." });
    if (settled.disposition === "superseded") return; // A newer run owns the screen.
    // The body is checked, not cast. `ExportSession` types a settled result as the generation
    // result, whose refusal shapes carry no `stages` or `requirements`, so a cast here would let
    // the sections below read fields that are not there. An endpoint that answered something else
    // is a failed run, which is exactly what it would be.
    const result = settled.result as unknown;
    if (!isOutcome(result)) {
      return setPhase({ kind: "failed", message: "The run returned something this preview could not read. Retry, or check the server log." });
    }
    // An app is a result with source. A run that completed without one does not take away an app the
    // reader already has. `outcome` is the one this run started over: runs are serialised, so nothing
    // else can have replaced it since.
    if (!result.source && outcome?.source) {
      // A run stopped by the export stage carries no `errors`; the stage that did not pass says why.
      const stopped = result.stages.filter((stage) => !stage.passed).map((stage) => ({ code: stage.name, message: stage.detail }));
      const reasons = result.errors?.length ? result.errors : stopped.length > 0 ? stopped : [{ code: result.status }];
      return setPhase({ kind: "no-app", requestId: result.requestId, reasons });
    }
    setOutcome(result);
    setPhase({ kind: "done", status: result.status });
  }, [partial, outcome]);

  const running = phase.kind === "running";
  const blocking = (outcome?.diagnostics ?? []).filter((d) => d.severity === "blocking");
  const advisory = (outcome?.diagnostics ?? []).filter((d) => d.severity !== "blocking");

  return (
    <div className="mx-auto grid grid-cols-[minmax(0,1fr)] max-w-5xl gap-10 px-4 py-10 sm:px-6 lg:px-8">
      <header className="border-b border-border pb-6">
        <p className="eyebrow">Workspace</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-[-0.02em] md:text-4xl">Generation preview</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          Runs the local Create generator once and shows everything it produced: what the contract can
          build, what it made of your description, what the audit said, the Figma operations, the React
          source, and the validated document rendered with the installed components. Development only —
          this route is not part of the site.
        </p>
        {capabilityError ? (
          <p role="alert" className="mt-4 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            {capabilityError}
          </p>
        ) : null}
      </header>

      {/* 1 — the description, with examples that are briefs rather than magic words. */}
      <section aria-labelledby="generate-describe" className="grid grid-cols-[minmax(0,1fr)] gap-4">
        <SectionHead index="01" label="Describe the application" meta={capability ? `${capability.components.length} components available` : "loading"} />
          {/* The head above is the heading a reader sees; this carries it into the outline. */}
          <h2 id="generate-describe" className="sr-only">Describe the application</h2>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <Label htmlFor="brief">What should it do?</Label>
          <Textarea
            id="brief"
            value={brief}
            onChange={(event) => setBrief(event.target.value)}
            rows={3}
            placeholder="An appointment workspace for a clinic…"
          />
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <p className="eyebrow">Examples</p>
          {/*
            A GRID, not a wrapping flex row. `truncate` only truncates against a constrained width,
            and in a flex row the button sizes to its content: these five sentences made the page
            1935px wide at a 360px viewport and gave the whole document a horizontal scrollbar —
            measured in a browser, which is the only place it shows. Grid tracks are bounded, so the
            text truncates and the row cannot push the page sideways. `min-w-0` is on the button
            because a flex child's default `min-width: auto` would restore the overflow.
          */}
          <div className="grid gap-2 sm:grid-cols-2">
            {EXAMPLES.map((example) => (
              <Button
                key={example}
                size="sm"
                variant="Ghost"
                onClick={() => setBrief(example)}
                className="kx-hit w-full min-w-0 justify-start text-start"
              >
                <span className="block w-full truncate">{example}</span>
              </Button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
          <Label htmlFor="requirements">Requirements to check, one per line (optional)</Label>
          <Textarea
            id="requirements"
            value={requirementText}
            onChange={(event) => setRequirementText(event.target.value)}
            rows={3}
            placeholder={"show appointment status\nlet a nurse edit the record"}
            className="font-mono text-xs"
          />
          <p className="text-xs text-muted-foreground">
            Each line is classified against the contract before anything is generated, so an
            unsupported requirement is named rather than quietly approximated.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2">
            <Label htmlFor="domain">Business domain (optional)</Label>
            <Input id="domain" value={domain} onChange={(event) => setDomain(event.target.value)} placeholder="commerce" list="generate-domains" className="w-full max-w-[14rem]" />
            <datalist id="generate-domains">
              {(capability?.domains ?? []).map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
            </datalist>
          </div>
          <div className="flex items-center gap-2 pb-2">
            <Switch id="partial" checked={partial} onCheckedChange={setPartial} />
            <Label htmlFor="partial">Keep what can be built (partial mode)</Label>
          </div>
          <div className="flex flex-wrap items-center gap-2 pb-1">
            <Button
              size="sm"
              onClick={() => run({ brief: brief.trim(), requirements, domain })}
              disabled={running || brief.trim().length < 8}
            >
              {running ? "Generating…" : "Generate"}
            </Button>
            {running ? (
              <Button ref={cancelRef} size="sm" variant="Outline" onClick={() => abort.current?.abort()}>
                <X className="size-4" aria-hidden />
                Cancel
              </Button>
            ) : null}
            {!running && lastRun.current ? (
              <Button ref={retryRef} size="sm" variant="Outline" onClick={() => run(lastRun.current!)}>
                <RotateCcw className="size-4" aria-hidden />
                Retry
              </Button>
            ) : null}
          </div>
        </div>

        {/* Progress, cancellation, timeout and failure, each said as itself. */}
        <p role="status" aria-live="polite" className="min-h-5 text-sm text-muted-foreground">
          {phase.kind === "running" ? "Generating. The run happens in one request, so there is no per-stage progress until it returns; Cancel stops it." : ""}
          {/*
            What the cancellation can promise depends on whether a run ever produced anything. On a
            FIRST run there is nothing below, and sending the reader to look for a previous result
            that was never produced is worse than saying less.
          */}
          {phase.kind === "cancelled" ? (outcome ? "Cancelled. Nothing was changed, and the previous result is still below." : "Cancelled. Nothing was generated, and nothing was changed.") : ""}
          {phase.kind === "timed-out" ? "The run passed two minutes and was stopped. Retry, or shorten the description." : ""}
          {phase.kind === "done" ? `Generated: ${phase.status}.` : ""}
        </p>
        {clipboard.state ? (
          <p role={clipboard.state.ok ? "status" : "alert"} aria-live="polite" className={clipboard.state.ok ? "sr-only" : "text-sm text-destructive"}>
            {clipboard.state.ok
              ? `${clipboard.state.what} copied to clipboard`
              : `Could not copy ${clipboard.state.what} — your browser blocked clipboard access. The text is on screen and can be selected.`}
          </p>
        ) : null}
        {phase.kind === "failed" ? (
          <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            {phase.message} Retry this run, or change the description and generate again. Nothing was saved.
          </p>
        ) : null}
        {/* The reason belongs to the newer request, so it is said here and not among the earlier app's sections. */}
        {phase.kind === "no-app" ? (
          <div role="alert" className="grid grid-cols-[minmax(0,1fr)] gap-1 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
            <h3 className="font-semibold">Why your most recent request, <span className="font-mono">{phase.requestId}</span>, produced no app</h3>
            {phase.reasons.map((reason, index) => <p key={`${reason.code}-${index}`}>{reason.code}{reason.message ? ` — ${reason.message}` : ""}</p>)}
            <p>Retry this run, or change the description and generate again.</p>
          </div>
        ) : null}
      </section>

      {outcome ? (
        <>
          {/* Whose result this is, before any of it is read. */}
          <OutcomeStanding outcome={outcome} phase={phase} />
          {/* 2 — the requirements, each with what the contract could say about it. */}
          {outcome.requirements.length > 0 ? (
            <section aria-labelledby="generate-requirements" className="grid grid-cols-[minmax(0,1fr)] gap-4">
              <SectionHead index="02" label="Requirements" meta={`overall ${outcome.support}`} />
          {/* The head above is the heading a reader sees; this carries it into the outline. */}
          <h2 id="generate-requirements" className="sr-only">Requirements</h2>
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                {/*
                  Keyed by POSITION, not by the text. The same requirement typed twice is a thing
                  people do, and two rows with one key is a collision React calls unsupported. The
                  two diagnostics lists below are keyed the same way for the same reason: two
                  identical findings are two findings.
                */}
                {outcome.requirements.map((requirement, index) => (
                  <li key={`${requirement.text}-${index}`} className="rounded-lg border border-border bg-muted/20 p-3">
                    <p className="text-body-sm text-foreground">{requirement.text}</p>
                    <p className="mt-1 font-mono text-xs text-muted-foreground">
                      {requirement.support === "full" ? "supported" : requirement.support === "partial" ? "partially supported" : "not supported"} — {requirement.reason}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* 3 — the stages, as they actually ran. */}
          <section aria-labelledby="generate-stages" className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <SectionHead index="03" label="What ran" meta={`${outcome.stages.filter((s) => s.passed).length} of ${outcome.stages.length} passed`} />
          {/* The head above is the heading a reader sees; this carries it into the outline. */}
          <h2 id="generate-stages" className="sr-only">What ran</h2>
            <ol className="grid grid-cols-[minmax(0,1fr)] gap-2">
              {outcome.stages.map((stage) => (
                <li key={stage.n} className="rounded-lg border border-border bg-muted/20 p-3">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-mono text-label-md text-primary">[{String(stage.n).padStart(2, "0")}]</span>
                    <span className="text-body-sm text-foreground">{stage.name}</span>
                    <span className="ms-auto font-mono text-label-md text-muted-foreground">
                      {!stage.executed ? "not run" : stage.passed ? "passed" : "did not pass"}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-muted-foreground">{stage.detail}</p>
                </li>
              ))}
            </ol>
          </section>

          {/* 4 — the inventory, counted from the document. */}
          {outcome.pages ? (
            <section aria-labelledby="generate-inventory" className="grid grid-cols-[minmax(0,1fr)] gap-4">
              <SectionHead index="04" label="What it generated" meta={`${outcome.pages.length} pages`} />
          {/* The head above is the heading a reader sees; this carries it into the outline. */}
          <h2 id="generate-inventory" className="sr-only">What it generated</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-lg border border-border bg-muted/20 p-4">
                  <p className="eyebrow">Pages</p>
                  <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-1 break-words font-mono text-xs text-muted-foreground">
                    {outcome.pages.map((page) => <li key={page.id}>{page.name} — {page.route} — {page.nodes} nodes</li>)}
                  </ul>
                </div>
                <div className="rounded-lg border border-border bg-muted/20 p-4">
                  <p className="eyebrow">Components used</p>
                  <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-1 break-words font-mono text-xs text-muted-foreground">
                    {(outcome.components ?? []).map((component) => <li key={component.ref}>{component.label} × {component.count}</li>)}
                  </ul>
                </div>
              </div>
              {(outcome.blocks ?? []).length > 0 ? (
                <div className="rounded-lg border border-border bg-muted/20 p-4">
                  <p className="eyebrow">Blocks expanded</p>
                  <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-1 break-words font-mono text-xs text-muted-foreground">
                    {(outcome.blocks ?? []).map((block) => <li key={block.ref}>{block.ref} → {block.expandedTo.length} components</li>)}
                  </ul>
                </div>
              ) : null}
              {(outcome.removed ?? []).length > 0 ? (
                <div className="rounded-lg border border-border bg-muted/20 p-4">
                  <p className="eyebrow">Removed, and why</p>
                  <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-1 break-words font-mono text-xs text-muted-foreground">
                    {(outcome.removed ?? []).map((node) => <li key={node.nodeId}>{node.ref ?? node.nodeId} — {node.reason}</li>)}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* 5 — the audit, blocking first. */}
          <section aria-labelledby="generate-quality" className="grid grid-cols-[minmax(0,1fr)] gap-4">
            <SectionHead index="05" label="Quality" meta={`${blocking.length} blocking · ${advisory.length} advisory`} />
          {/* The head above is the heading a reader sees; this carries it into the outline. */}
          <h2 id="generate-quality" className="sr-only">Quality</h2>
            {blocking.length > 0 ? (
              <div role="alert" className="grid grid-cols-[minmax(0,1fr)] gap-1 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
                {blocking.map((finding, index) => <p key={`${finding.code}-${index}`}>{finding.code} — {finding.message}</p>)}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                No blocking finding. That is an automated audit of this document, not an accessibility certification.
              </p>
            )}
            {advisory.length > 0 ? (
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-1 rounded-lg border border-border bg-muted/20 p-3 font-mono text-xs text-muted-foreground">
                {advisory.map((finding, index) => <li key={`${finding.code}-${index}`}>{finding.severity} · {finding.code} — {finding.message}</li>)}
              </ul>
            ) : null}
          </section>

          {/* 6 — the Figma specification, and the proof it stayed local. */}
          {outcome.figma ? (
            <section aria-labelledby="generate-figma" className="grid grid-cols-[minmax(0,1fr)] gap-4">
              <SectionHead index="06" label="Figma specification" meta={`${outcome.figma.operations} operations, local adapter`} />
          {/* The head above is the heading a reader sees; this carries it into the outline. */}
          <h2 id="generate-figma" className="sr-only">Figma specification</h2>
              <SourcePanel label="Figma operation log" filename="figma-operations.log" text={outcome.figma.log.join("\n")} clipboard={clipboard} />
              <p className="text-xs text-muted-foreground">
                Compiled through the in-memory adapter. Nothing was written to Figma, and the stage above
                reports how many operations attempted a remote address.
              </p>
            </section>
          ) : null}

          {/* 7 — the React source. */}
          {outcome.source ? (
            <section aria-labelledby="generate-source" className="grid grid-cols-[minmax(0,1fr)] gap-4">
              <SectionHead index="07" label="React source" meta={`${outcome.source.split("\n").length} lines`} />
          {/* The head above is the heading a reader sees; this carries it into the outline. */}
          <h2 id="generate-source" className="sr-only">React source</h2>
              <SourcePanel label="Generated React source" filename="design.tsx" text={outcome.source} clipboard={clipboard} />
              {outcome.theme ? <SourcePanel label="Generated theme" filename="theme.css" text={outcome.theme} clipboard={clipboard} /> : null}
            </section>
          ) : null}

          {/* 8 — the rendered document, with what it is said plainly. */}
          {outcome.document ? (
            <section aria-labelledby="generate-rendered" className="grid grid-cols-[minmax(0,1fr)] gap-4">
              <SectionHead index="08" label="Rendered preview" meta="the validated document" />
          {/* The head above is the heading a reader sees; this carries it into the outline. */}
          <h2 id="generate-rendered" className="sr-only">Rendered preview</h2>
              <p className="text-xs text-muted-foreground">
                The validated document, drawn with the installed KinetixUI components. The generated
                source above is shown as source and is not executed here, so what you see is the
                document the exporter read — not a run of its output.
              </p>
              <DocumentView document={outcome.document} />
            </section>
          ) : null}

          {/* A run that produced nothing says why, and what to do about it. */}
          {outcome.errors && outcome.errors.length > 0 ? (
            <section aria-labelledby="generate-errors" className="grid grid-cols-[minmax(0,1fr)] gap-4">
              <SectionHead index="09" label="Why nothing was generated" meta={outcome.status} />
          {/* The head above is the heading a reader sees; this carries it into the outline. */}
          <h2 id="generate-errors" className="sr-only">Why nothing was generated</h2>
              <div role="alert" className="grid grid-cols-[minmax(0,1fr)] gap-1 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
                {outcome.errors.map((error, index) => <p key={`${error.code}-${index}`}>{error.code}{error.message ? ` — ${error.message}` : ""}</p>)}
              </div>
              <p className="text-xs text-muted-foreground">
                Nothing partial was exported. Keep the description and retry, or turn on partial mode to
                keep whatever the contract can build and have the rest named.
              </p>
            </section>
          ) : null}
        </>
      ) : null}

      {/*
        Capability discovery. Always the last child, so with no result it is directly under the form
        and with one it follows the result, without being remounted when the first result arrives.
        Its number follows its place: 02 before a result, 10 after the result's 02 to 09.
      */}
      {capability ? (
        <section aria-labelledby="generate-capability" className="grid grid-cols-[minmax(0,1fr)] gap-4">
          <SectionHead index={outcome ? "10" : "02"} label="What can be built" meta={capability.source} />
          {/* The head above is the heading a reader sees; this carries it into the outline. */}
          <h2 id="generate-capability" className="sr-only">What can be built</h2>
          <p className="text-body-sm text-muted-foreground">{capability.summary}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-muted/20 p-4">
              <p className="eyebrow">Components</p>
              <p className="mt-2 break-words font-mono text-xs leading-relaxed text-muted-foreground">
                {capability.components.map((c) => c.label).join(" · ")}
              </p>
            </div>
            <div className="rounded-lg border border-border bg-muted/20 p-4">
              <p className="eyebrow">Blocks</p>
              <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-1 break-words font-mono text-xs text-muted-foreground">
                {capability.blocks.map((b) => (
                  <li key={b.id}>
                    {b.id} — {b.status === "composable" ? `composes ${b.composedOf.length} components` : "not composable"}
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="rounded-lg border border-border bg-muted/20 p-4">
            <p className="eyebrow">Not supported</p>
            <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-1 text-xs text-muted-foreground">
              {capability.unsupported.map((u) => <li key={u.subject}><span className="text-foreground">{u.subject}</span> — {u.reason}</li>)}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Export targets: {capability.platforms.map((p) => `${p.target} ${p.emitted ? "emitted" : "not emitted"}`).join(" · ")}.
            </p>
          </div>
        </section>
      ) : null}
    </div>
  );
}
