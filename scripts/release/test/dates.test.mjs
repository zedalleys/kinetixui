import assert from "node:assert/strict";
import { it } from "node:test";
import { releaseDateErrors } from "../dates.mjs";

const core = { version: "0.24.1", releaseGroup: "core" };
const source = 'export const RELEASES: Release[] = [\n  {\n    version: "0.24.1",\n    date: "2026-10-13",\n  },\n];';
const plan = { publish: [core], alreadyPublished: [] };
const angular = { version: "0.26.4", releaseGroup: "angular" };
const iot = { version: "0.7.0", releaseGroup: "iot" };
const noRegister = { groupDates: null };

it("allows first core publication on the notes' UTC date", () => {
  const { errors, checked } = releaseDateErrors({ plan, source, today: "2026-10-13", ...noRegister });
  assert.deepEqual(errors, []);
  assert.deepEqual(checked, [
    { group: "core", version: "0.24.1", date: "2026-10-13", source: "apps/web/src/lib/releases.ts" },
  ]);
});

it("blocks stale or missing notes before any upload", () => {
  assert.equal(releaseDateErrors({ plan, source, today: "2026-10-14", ...noRegister }).errors.length, 1);
  assert.equal(releaseDateErrors({ plan, source: "", today: "2026-10-13", ...noRegister }).errors.length, 1);
});

it("keeps dates intact during partial publication recovery", () => {
  const { errors, checked } = releaseDateErrors({
    plan: { ...plan, alreadyPublished: [core] }, source, today: "2026-10-14", ...noRegister,
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(checked, []);
});

it("does not apply the core date to an independent Angular release", () => {
  // The core entry is dated 2026-10-13 and today IS 2026-10-13, so a core-keyed check would pass.
  // Angular must be judged by its own date, and 2026-10-11 is not today.
  const { errors } = releaseDateErrors({
    plan: { publish: [angular], alreadyPublished: [] }, source, today: "2026-10-13",
    groupDates: { angular: { "0.26.4": "2026-10-11" } },
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /angular 0\.26\.4 release notes are dated 2026-10-11/);
});

it("admits an Angular-only release dated today", () => {
  const { errors, checked } = releaseDateErrors({
    plan: { publish: [angular], alreadyPublished: [] }, source: "", today: "2026-10-13",
    groupDates: { angular: { "0.26.4": "2026-10-13" } },
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(checked, [
    { group: "angular", version: "0.26.4", date: "2026-10-13", source: "release/release-dates.json" },
  ]);
});

it("fails closed when a non-core group has no represented date", () => {
  // This is the architecture gap: before, an Angular-only plan returned [] because the function
  // looked for `core`, found none, and stopped asking. Silence is not evidence.
  const { errors, checked } = releaseDateErrors({
    plan: { publish: [angular], alreadyPublished: [] }, source: "", today: "2026-10-13",
    groupDates: { angular: {} },
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /angular 0\.26\.4 release notes are dated <missing>/);
  assert.deepEqual(checked, []);
});

it("fails closed when the register itself is absent", () => {
  const { errors } = releaseDateErrors({
    plan: { publish: [iot], alreadyPublished: [] }, source: "", today: "2026-10-13", ...noRegister,
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /release\/release-dates\.json does not exist/);
});

it("rejects a date that is not YYYY-MM-DD rather than comparing it", () => {
  const { errors } = releaseDateErrors({
    plan: { publish: [iot], alreadyPublished: [] }, source: "", today: "2026-10-13",
    groupDates: { iot: { "0.7.0": "13 October 2026" } },
  });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /is not YYYY-MM-DD/);
});

it("judges a mixed cohort group by group", () => {
  const { errors, checked } = releaseDateErrors({
    plan: { publish: [core, angular], alreadyPublished: [] }, source, today: "2026-10-13",
    groupDates: { angular: { "0.26.4": "2026-10-13" } },
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(checked.map((c) => `${c.group} ${c.version}`), ["core 0.24.1", "angular 0.26.4"]);
});

it("reports every undated group in a mixed cohort, not just the first", () => {
  const { errors } = releaseDateErrors({
    plan: { publish: [core, angular, iot], alreadyPublished: [] }, source, today: "2026-10-14",
    groupDates: { angular: {}, iot: {} },
  });
  assert.equal(errors.length, 3);
});
