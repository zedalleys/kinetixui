/**
 * harness-allowlist.mjs — the containment contract for the harness's throwaway static server.
 *
 * CodeQL alert 31 ("Uncontrolled data used in path expression") was real: the gate's server built the
 * path it read by concatenating the request onto the harness directory, so `../` or an encoded
 * traversal resolved outside it. Adding checks to that expression is the wrong repair, because the
 * request still decides the path. Here the request decides nothing: it can only SELECT an entry from
 * an allowlist enumerated from the built harness before the server starts, and `readFileSync` is
 * handed a value from that allowlist and never a value derived from a request.
 *
 * Enumeration, not the request, is where filesystem safety is established:
 *   - every candidate is `lstat`ed, and anything that is not a regular file is excluded, so a symlink
 *     is never an entry;
 *   - every entry's real path must sit inside the real harness root, compared with a trailing
 *     separator so that a sibling directory sharing a prefix (`…/harness-evil` against `…/harness`)
 *     cannot pass as the root;
 *   - two candidates that normalise to one served key are a conflict and throw, rather than one of
 *     them silently winning;
 *   - `evidence/` is left out: the gate writes into it while running, and it is not part of the page.
 */
import { readdirSync, lstatSync, realpathSync } from "node:fs";
import { extname, join, sep } from "node:path";

/** The content types the harness needs. An entry's type is resolved from the real file at enumeration. */
export const TYPES = {
  ".html": "text/html",
  ".css": "text/css",
  ".mjs": "text/javascript",
  ".json": "application/json",
};

/** Directories under the harness root that are not part of the served page. */
const NOT_SERVED = new Set(["evidence"]);

/**
 * `true` when `target` is the directory `root` itself or something beneath it. The trailing separator
 * is the whole point: without it `/tmp/h-evil/x` starts with `/tmp/h` and would be accepted.
 */
export function containedIn(root, target) {
  if (target === root) return true;
  return target.startsWith(root.endsWith(sep) ? root : root + sep);
}

/**
 * Walk the built harness and return `Map<servedKey, {file, type}>`, where `servedKey` is the URL path
 * (`/index.html`, `/vocabulary/normalise.mjs`) and `file` is an absolute real path proven to be inside
 * the root. Throws on a conflicting key, so an ambiguous allowlist fails loudly instead of guessing.
 */
export function buildAllowlist(dir) {
  const root = realpathSync(dir);
  const out = new Map();
  const walk = (absDir, prefix) => {
    for (const name of readdirSync(absDir).sort()) {
      const abs = join(absDir, name);
      let st;
      try {
        st = lstatSync(abs);
      } catch {
        continue; // vanished between readdir and lstat; it simply does not become an entry
      }
      if (st.isSymbolicLink()) continue; // never an entry, whatever it points at
      if (st.isDirectory()) {
        if (prefix === "" && NOT_SERVED.has(name)) continue;
        walk(abs, `${prefix}/${name}`);
        continue;
      }
      if (!st.isFile()) continue;
      let real;
      try {
        real = realpathSync(abs);
      } catch {
        continue;
      }
      if (!containedIn(root, real)) continue; // cannot happen for a plain file under root; asserted anyway
      const key = `${prefix}/${name}`;
      if (out.has(key)) throw new Error(`harness allowlist: conflicting entry for ${key}`);
      out.set(key, { file: real, type: TYPES[extname(name)] ?? "application/octet-stream" });
    }
  };
  walk(root, "");
  return out;
}

/**
 * Map a raw request URL to an allowlist entry, or `null`. The returned object's `file` comes from the
 * allowlist; nothing from `url` reaches a path expression. A malformed percent-encoding is a miss, not
 * a throw, so a stray request cannot end the gate.
 */
export function selectEntry(allow, url) {
  const raw = (url || "/").split("?")[0].split("#")[0];
  let decoded;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null; // malformed encoding: no entry, and no path was built from it
  }
  const key = decoded === "/" ? "/index.html" : decoded;
  return allow.get(key) ?? null;
}
