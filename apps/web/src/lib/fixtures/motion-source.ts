import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * The motion reference's data, read from the motion contract and the motion primitives.
 *
 * ── Why the contract is the source, and what that buys ───────────────────
 *
 * `tokens/contracts/motion.json` already records, per role, exactly what the brief asks a motion
 * document to explain: the duration tiers and easings it is allowed to use, the properties it animates,
 * its reduced-motion form, the gates that are its evidence, every platform that consumes it with the
 * literal text each consumer is expected to contain, and any deviation with the reason for it.
 * `scripts/check-motion-tokens.mjs` holds the contract to the source.
 *
 * So the reference writes none of that down. It reads it. The consequence that matters:
 *
 *   A ROLE'S `status` IS PRINTED AS THE CONTRACT STATES IT, never upgraded.
 *
 * The contract distinguishes `proven` from `observed`, and the distinction is load-bearing — the
 * selection-indicator role is `observed` with a note explaining that promotion requires a SECOND
 * platform consuming it and no other platform has a travelling indicator. A page that called that
 * "verified motion" would be making a claim the repository deliberately has not made. Reading `status`
 * is what makes it impossible to do by accident.
 *
 * A role's `deviations` are printed too, with their reasons, because a deviation is the part of a
 * motion story a document is most tempted to leave out.
 */

const ROOT = path.resolve(process.cwd(), "../..");

export type MotionConsumer = { platform: string; file: string; expects: string[] };

export type MotionDeviation = { platform: string; file: string; uses: string; reason: string };

export type MotionRole = {
  id: string;
  /** The contract's own word. `proven` and `observed` are not synonyms and are not merged. */
  status: string;
  duration: string[];
  easing: string[];
  properties: string[];
  reducedForm: string;
  evidence: string[];
  note: string | null;
  consumers: MotionConsumer[];
  deviations: MotionDeviation[];
};

export type MotionTier = { id: string; value: string; description: string | null };

export type MotionEasing = { id: string; css: string | null; raw: unknown; description: string | null };

export type MotionReference = {
  roles: MotionRole[];
  tiers: MotionTier[];
  easings: MotionEasing[];
  /** `reducedForm` id → the contract's sentence for it. */
  reducedForms: Record<string, string>;
  /** Dimensions the contract says are deliberately NOT tokenised. Printed, not hidden. */
  untokenised: Record<string, unknown>;
};

const asStrings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];

const asString = (value: unknown): string | null => (typeof value === "string" ? value : null);

export async function readMotionReference(): Promise<MotionReference> {
  const contract = JSON.parse(
    await readFile(path.join(ROOT, "tokens/contracts/motion.json"), "utf8"),
  ) as Record<string, Record<string, Record<string, unknown>>>;
  const primitives = JSON.parse(
    await readFile(path.join(ROOT, "tokens/primitives/motion.json"), "utf8"),
  ) as Record<string, Record<string, Record<string, unknown>>>;

  const roles: MotionRole[] = Object.entries(contract.roles ?? {}).map(([id, role]) => ({
    id,
    status: asString(role.status) ?? "unstated",
    duration: asStrings(role.duration),
    easing: asStrings(role.easing),
    properties: asStrings(role.properties),
    reducedForm: asString(role.reducedForm) ?? "unstated",
    evidence: asStrings(role.evidence),
    note: asString(role.note),
    consumers: (Array.isArray(role.consumers) ? role.consumers : []).map((entry) => {
      const consumer = entry as Record<string, unknown>;
      return {
        platform: asString(consumer.platform) ?? "unknown",
        file: asString(consumer.file) ?? "",
        expects: asStrings(consumer.expects),
      };
    }),
    deviations: (Array.isArray(role.deviations) ? role.deviations : []).map((entry) => {
      const deviation = entry as Record<string, unknown>;
      return {
        platform: asString(deviation.platform) ?? "unknown",
        file: asString(deviation.file) ?? "",
        uses: asString(deviation.uses) ?? "",
        reason: asString(deviation.reason) ?? "",
      };
    }),
  }));

  const tiers: MotionTier[] = Object.entries(primitives.duration ?? {}).map(([id, token]) => ({
    id,
    value: asString(token.$value) ?? "",
    description: asString(token.$description),
  }));

  const easings: MotionEasing[] = Object.entries(primitives.easing ?? {}).map(([id, token]) => ({
    id,
    raw: token.$value,
    css:
      Array.isArray(token.$value) && token.$value.length === 4 && token.$value.every((n) => typeof n === "number")
        ? `cubic-bezier(${(token.$value as number[]).join(", ")})`
        : null,
    description: asString(token.$description),
  }));

  const reducedForms: Record<string, string> = {};
  for (const [id, sentence] of Object.entries(contract.reducedForms ?? {})) {
    if (typeof sentence === "string") reducedForms[id] = sentence;
  }

  return { roles, tiers, easings, reducedForms, untokenised: contract.untokenised ?? {} };
}
