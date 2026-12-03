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
        reason: `${result.removed.length} node(s) could not be expressed and were removed; the application is incomplete and must be presented as partial`,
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
}

export class ExportSession {
  #next = 1;
  #highest = 0;
  #latest: Settled | undefined;
  readonly history: Settled[] = [];

  /** The newest settled result, which a late one never replaces. */
  latest(): Settled | undefined {
    return this.#latest;
  }

  async submit(
    run: (context: { signal: AbortSignal; sequence: number }) => GenerationResult | Promise<GenerationResult>,
    options: { signal?: AbortSignal; timeoutMs?: number } = {},
  ): Promise<Settled> {
    const sequence = this.#next++;

    // An `abort` listener does NOT fire for a signal that is already aborted — the event was
    // dispatched before this call existed. So a request cancelled between the user's keystroke and
    // this line used to run to completion and be recorded as `latest`: the work was done, paid for
    // and shown for a request the user had withdrawn. The already-aborted case is settled here,
    // before any work starts, and `run` is never called.
    if (options.signal?.aborted) {
      const settled: Settled = { sequence, disposition: "cancelled" };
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
        : { sequence, disposition: "failed", error: String((error as Error).message) };
    } finally {
      if (timer) clearTimeout(timer);
      options.signal?.removeEventListener("abort", abort);
    }

    // A run that finished behind a newer one is recorded and discarded, never promoted.
    if (settled.disposition === "latest" && sequence < this.#highest) settled = { ...settled, disposition: "superseded" };
    if (settled.disposition === "latest") {
      this.#highest = sequence;
      this.#latest = settled;
    }
    this.history.push(settled);
    return settled;
  }
}

export const createExportSession = () => new ExportSession();
