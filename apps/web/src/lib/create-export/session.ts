/**
 * session.ts — A5: the failure lifecycle around a generation request.
 *
 * `createSession` in scripts/create-engines/pipeline.mjs already sequences the blueprint pipeline and
 * marks a late run superseded. This does the same job for the export path, which the pipeline session
 * does not cover, and adds the two rules M5.53 states as requirements: an older request must not
 * overwrite a newer result, and invalid or unsupported output must not reach export.
 *
 * The second rule is enforced by making eligibility a function of the status rather than of the
 * presence of source. A `partially-supported` result HAS source and is still not shippable without
 * the caller acknowledging what was dropped — so `eligibility` returns a reason, and a caller that
 * ignores it has to ignore something that said no out loud.
 */
import type { GenerationResult, GenerationStatus } from "./request";

export type Disposition = "latest" | "superseded" | "cancelled" | "timed-out" | "failed";

export type Settled = {
  sequence: number;
  disposition: Disposition;
  status?: GenerationStatus;
  result?: GenerationResult;
  error?: string;
};

export type Eligibility = { eligible: boolean; reason: string; acknowledgementRequired: boolean };

/** What may be handed to a user as an application, and on what condition. */
export function eligibility(result: GenerationResult | undefined): Eligibility {
  if (!result) return { eligible: false, reason: "no result", acknowledgementRequired: false };
  switch (result.status) {
    case "fully-supported":
      return { eligible: true, reason: "every node in the request exported", acknowledgementRequired: false };
    case "partially-supported":
      return {
        eligible: true,
        acknowledgementRequired: true,
        // The type says `removed` is always here. A response that crossed the network is not held to
        // it: `runGeneration` omits the list when validation or the audit stops a partial run. This
        // is read while a run settles, so throwing here would leave the request unanswered.
        reason: Array.isArray(result.removed)
          ? `${result.removed.length} node(s) could not be expressed and were removed; the application is incomplete and must be presented as partial`
          : "the run did not report which parts were removed; the application is incomplete and must still be presented as partial",
      };
    case "unsupported":
      return { eligible: false, reason: "the request named nothing this exporter can express", acknowledgementRequired: false };
    case "invalid-output":
      return { eligible: false, reason: "the generated document failed validation; invalid output must not proceed to export", acknowledgementRequired: false };
    case "provider-refused":
      return { eligible: false, reason: "the provider declined the request; a refusal is not something to route around", acknowledgementRequired: false };
    case "operational-failure":
      return { eligible: false, reason: "the run failed; retry is the recovery, not export", acknowledgementRequired: false };
  }
  // The switch above is exhaustive over `GenerationStatus`, so the typechecker agreed this line
  // could not be reached — and with no `default` the function fell off the end and returned
  // `undefined` while its signature said `Eligibility`. Any caller reading `.eligible` on a result
  // whose status is not one of the six threw a TypeError at the exact point a shippability decision
  // was being made. A status the exporter does not recognise is not a status it can vouch for, so
  // the honest answer is no.
  return {
    eligible: false,
    reason: `the result carries a status this exporter does not recognise (${JSON.stringify((result as { status?: unknown }).status)})`,
    acknowledgementRequired: false,
  };
}

/**
 * The reason a run failed, in words a reader can act on. Exported because the generation run is not
 * the only request whose rejection reaches a reader: the workspace's capability request carried the
 * same `String((error as Error).message)` and the same defect, and a second copy of this reasoning
 * is a second place for it to come back.
 *
 * This was `String((error as Error).message)`, which is `"undefined"` for anything thrown that is
 * not an Error — a string, a plain object with a `code`, a rejection carrying a response body. The
 * failure reason was destroyed exactly when a retry decision depended on it, and the cast made the
 * typechecker agree that it could not happen.
 */
export function reasonOf(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  if (error && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message) return message;
    try {
      // A plain object's own fields are the only reason it carries. `String({})` is
      // "[object Object]", which says less than nothing.
      const json = JSON.stringify(error);
      if (json && json !== "{}") return json;
    } catch {
      // A circular or unserialisable value falls through to the generic sentence below.
    }
  }
  return `the run threw a value with no message (${Object.prototype.toString.call(error)})`;
}

export class ExportSession {
  #next = 1;
  /**
   * The highest sequence that has SETTLED, in any disposition. It used to advance only on success,
   * which made a newer failure invisible to the ordering rule: an older run landing after it was
   * promoted to `latest`, and the user was shown an application for a brief they had replaced. The
   * question the rule has to answer is "has anything newer finished", and a failure finishing is
   * still something newer finishing.
   */
  #highestSettled = 0;
  #latest: Settled | undefined;
  /**
   * The selection side of the model, kept apart from the history side above. `#latest` answers
   * "which settled run is newest"; these three answer "what may be handed to the user right now",
   * which is a different question and used to have no answer at all. EXPORT-SESSION-CONTRACT.md Rules 1 and 4-6.
   */
  #latestRequested = 0;
  #currentExport: Settled | undefined;
  #lastSuccessful: Settled | undefined;
  #failure: Settled | undefined;
  readonly #pending = new Set<number>();
  readonly history: Settled[] = [];

  /**
   * The newest settled result under the settlement-time rule. Kept for the callers that already
   * read it. It does NOT answer "is this the current export": after a newer request fails or while
   * one is in flight it still returns the older success, which is why `currentExport` exists.
   */
  latest(): Settled | undefined {
    return this.#latest;
  }

  /** The highest sequence ever submitted. Monotonic. */
  latestRequested(): number {
    return this.#latestRequested;
  }

  /** The sequences submitted and not yet settled, ascending. */
  pending(): number[] {
    return [...this.#pending].sort((a, b) => a - b);
  }

  /**
   * The settled, eligible result of `latestRequested`, and only of that sequence. Undefined while
   * the newest request is pending, and undefined once it has failed, been cancelled, timed out or
   * settled with a status `eligibility` refuses.
   */
  currentExport(): Settled | undefined {
    return this.#currentExport;
  }

  /**
   * The highest-sequence settlement that produced an eligible result, whatever has happened since.
   * This is what the user still has in front of them; it must be presented as *last successful*
   * and never as current unless `currentExport()` returns the same settlement.
   */
  lastSuccessful(): Settled | undefined {
    return this.#lastSuccessful;
  }

  /** The newest request's settlement when that settlement was not an eligible result. */
  failure(): Settled | undefined {
    return this.#failure;
  }

  /**
   * Records that `sequence` has settled, and says whether anything NEWER settled first. Called for
   * every disposition from the one place each of them leaves, so no path can settle without taking
   * part in the ordering.
   */
  #settleOrder(sequence: number): { superseded: boolean } {
    const superseded = sequence < this.#highestSettled;
    if (sequence > this.#highestSettled) this.#highestSettled = sequence;
    return { superseded };
  }

  /**
   * Applies one settlement to the selection side. Called from every path that settles, including
   * the already-aborted early return, so a request cannot leave `pending` without being answered.
   *
   * Eligibility is asked here rather than assumed from the disposition: a run can resolve with
   * `invalid-output` or `provider-refused`, which `#settleOrder` promotes to `latest` because it
   * finished newest, and which must not become an export. EXPORT-SESSION-CONTRACT.md U5.
   */
  #settleSelection(settled: Settled): void {
    this.#pending.delete(settled.sequence);
    // Rule 2: an older completion sets nothing. It is already in history as superseded.
    if (settled.sequence !== this.#latestRequested) return;
    if (settled.disposition === "latest" && eligibility(settled.result).eligible) {
      this.#currentExport = settled;
      this.#lastSuccessful = settled;
      this.#failure = undefined;
      return;
    }
    // Rule 4: the newest request did not produce something shippable, so there is no current
    // export. `#lastSuccessful` is deliberately left alone — a failed new request is not a reason
    // to take the user's existing application away, only a reason to stop calling it current.
    this.#currentExport = undefined;
    this.#failure = settled;
  }

  async submit(
    run: (context: { signal: AbortSignal; sequence: number }) => GenerationResult | Promise<GenerationResult>,
    options: { signal?: AbortSignal; timeoutMs?: number } = {},
  ): Promise<Settled> {
    const sequence = this.#next++;
    // Rule 6: submitting re-opens the question, on the keystroke rather than on the response. The
    // user goes from "this is your application" to "this was your last one, a newer request is in
    // flight" immediately, because that is what is true immediately.
    this.#latestRequested = sequence;
    this.#currentExport = undefined;
    this.#failure = undefined;
    this.#pending.add(sequence);

    // An `abort` listener does NOT fire for a signal that is already aborted — the event was
    // dispatched before this call existed. So a request cancelled between the user's keystroke and
    // this line used to run to completion and be recorded as `latest`: the work was done, paid for
    // and shown for a request the user had withdrawn. The already-aborted case is settled here,
    // before any work starts, and `run` is never called.
    if (options.signal?.aborted) {
      const settled: Settled = { sequence, disposition: "cancelled" };
      this.#settleOrder(sequence);
      this.#settleSelection(settled);
      this.history.push(settled);
      return settled;
    }

    const controller = new AbortController();
    const abort = () => controller.abort();
    options.signal?.addEventListener("abort", abort, { once: true });

    // The timer is HELD, not unref'd. An unref'd timer lets the event loop drain while the promise is
    // still pending, which under `node --test` reads as a cancellation rather than a timeout — a
    // timeout a test cannot observe is not a timeout.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = options.timeoutMs === undefined
      ? undefined
      : new Promise<"timed-out">((resolve) => { timer = setTimeout(() => resolve("timed-out"), options.timeoutMs); });

    let settled: Settled;
    try {
      const work = (async () => await run({ signal: controller.signal, sequence }))();
      const outcome = timeout ? await Promise.race([work, timeout]) : await work;
      if (outcome === "timed-out") {
        controller.abort();
        settled = { sequence, disposition: "timed-out" };
      } else if (controller.signal.aborted) {
        settled = { sequence, disposition: "cancelled" };
      } else {
        settled = { sequence, disposition: "latest", status: outcome.status, result: outcome };
      }
    } catch (error) {
      settled = controller.signal.aborted
        ? { sequence, disposition: "cancelled" }
        : { sequence, disposition: "failed", error: reasonOf(error) };
    } finally {
      if (timer) clearTimeout(timer);
      options.signal?.removeEventListener("abort", abort);
    }

    // A run that finished behind a newer one is recorded and discarded, never promoted — whatever
    // the newer one's own disposition was.
    const { superseded } = this.#settleOrder(sequence);
    if (settled.disposition === "latest" && superseded) settled = { ...settled, disposition: "superseded" };
    // An already-promoted result is NOT cleared by a later failure. If this run was the newest when
    // it succeeded, it is still the application the user has in front of them; a subsequent failed
    // request is a failed request, not a reason to take their work away.
    if (settled.disposition === "latest") {
      // The mirror of the rule above: a run that was promoted and has now been OVERTAKEN stops being
      // the latest. The settlement is updated in place, because history and the caller that awaited
      // it hold the same object, and rewriting a copy in history alone left the caller's copy still
      // reading `latest`.
      if (this.#latest) this.#latest.disposition = "superseded";
      this.#latest = settled;
    }
    this.#settleSelection(settled);
    this.history.push(settled);
    return settled;
  }
}

export const createExportSession = () => new ExportSession();
