/** Publication-date evidence, per release GROUP.
 *
 * Before the first upload of a group, the notes for that group must be dated for the actual UTC
 * release day. A group already published retains its date during partial or tag-only recovery.
 *
 * WHERE A GROUP'S DATE LIVES
 *
 * `RELEASES` in apps/web/src/lib/releases.ts is keyed by CORE version and carries `date` for that
 * core release. There is no entry for a non-core cohort at all — core 0.27.0 shipped beside Angular
 * 0.26.2 and only the core one has a note — so an Angular-only or IoT-only release had nowhere to
 * state its date. This function previously looked for `core` and returned `[]` when it found none,
 * which meant such a release passed the date gate by never being asked.
 *
 * So: core reads RELEASES, unchanged. Every other group reads `release/release-dates.json`, a
 * register keyed group -> version -> YYYY-MM-DD. Core is deliberately NOT duplicated there; one
 * concept, one home. A mixed cohort is unambiguous because each group names its own version.
 *
 * FAIL CLOSED
 *
 * A group being published with no date anywhere is an ERROR, not a silent pass and not a
 * NOT CHECKED log. Accounting for what was skipped is not enforcement: a release either has dated
 * evidence for every group it publishes, or it does not go out. The returned `checked` array says
 * which groups were proved and from which source, so a caller can tell a valid release from one
 * whose evidence is incomplete without parsing messages.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The `date` of a core version's entry in the RELEASES source, or null. */
function coreDateFromSource(source, version) {
  const block = source
    .slice(source.indexOf("export const RELEASES"))
    .split(/\n  \{\n    version: "/)
    .slice(1)
    .find((entry) => entry.startsWith(`${version}"`));
  return block?.match(/date: "([^"]+)"/)?.[1] ?? null;
}

/** The group register, or null when the file is absent. A malformed one is an error, not an absence. */
export function readGroupDates(root) {
  const file = path.join(root, "release/release-dates.json");
  let raw;
  try {
    raw = readFileSync(file, "utf8");
  } catch {
    return null;
  }
  const parsed = JSON.parse(raw);
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`release/release-dates.json must be an object.`);
  }
  if (parsed.schemaVersion !== 1) {
    throw new Error(
      `release/release-dates.json declares schemaVersion ${JSON.stringify(parsed.schemaVersion)}; this tooling reads 1.`,
    );
  }
  if (parsed.groups === null || typeof parsed.groups !== "object" || Array.isArray(parsed.groups)) {
    throw new Error(`release/release-dates.json needs a "groups" object.`);
  }
  if (Object.prototype.hasOwnProperty.call(parsed.groups, "core")) {
    throw new Error(
      `release/release-dates.json declares a "core" group. Core dates live in apps/web/src/lib/releases.ts; ` +
        `two homes for one date is how they drift apart.`,
    );
  }
  return parsed.groups;
}

export function releaseDateErrors({
  plan,
  source,
  root = process.cwd(),
  groupDates = undefined,
  today = new Date().toISOString().slice(0, 10),
}) {
  const errors = [];
  const checked = [];

  let register;
  try {
    register = groupDates !== undefined ? groupDates : readGroupDates(root);
  } catch (error) {
    return { errors: [error.message], checked };
  }

  const published = new Set(plan.alreadyPublished.map((target) => target.releaseGroup));
  const seen = new Set();
  for (const target of plan.publish) {
    const group = target.releaseGroup;
    if (published.has(group)) continue;
    const key = `${group}@${target.version}`;
    if (seen.has(key)) continue;
    seen.add(key);

    let date = null;
    let where;
    if (group === "core") {
      where = "apps/web/src/lib/releases.ts";
      date = coreDateFromSource(source, target.version);
    } else {
      where = "release/release-dates.json";
      if (register === null) {
        errors.push(
          `${group} ${target.version} is being published and release/release-dates.json does not exist, ` +
            `so no publication date is represented for it. Add the register before releasing a non-core group. ` +
            `No package was published.`,
        );
        continue;
      }
      date = register?.[group]?.[target.version] ?? null;
      if (date !== null && !ISO_DATE.test(date)) {
        errors.push(
          `${group} ${target.version} has date ${JSON.stringify(date)} in ${where}, which is not YYYY-MM-DD. ` +
            `No package was published.`,
        );
        continue;
      }
    }

    if (date === null || date === undefined) {
      errors.push(
        `${group} ${target.version} release notes are dated <missing> in ${where}; first publication requires ` +
          `${today} (UTC). Refresh the Version PR release date and obtain approval before merging. No package was published.`,
      );
      continue;
    }
    if (date !== today) {
      errors.push(
        `${group} ${target.version} release notes are dated ${date}; first publication requires ${today} (UTC). ` +
          `Refresh the Version PR release date and obtain approval before merging. No package was published.`,
      );
      continue;
    }
    checked.push({ group, version: target.version, date, source: where });
  }

  return { errors, checked };
}
