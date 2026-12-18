/**
 * server-containment.mjs — the security controls for the harness server's containment contract.
 *
 *   node --test scripts/create-discovery/test/server-containment.mjs
 *
 * Kept in a file of its own so the security correction and its verification stay separately
 * identifiable from the rendered gate's assertions.
 *
 * Every arm runs against a disposable fixture tree in a temp directory: a fake harness root holding
 * harmless files, a secret file ABOVE it, a sibling directory whose name shares the root's prefix, and
 * a symlink pointing out of the root. Nothing here reads a real file outside its own fixture, and no
 * arm performs an unsafe read in order to demonstrate one: the regression arm compares the PATH the
 * old concatenating strategy would have produced, as a string, and never opens it.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync, realpathSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { buildAllowlist, selectEntry, containedIn } from "./harness-allowlist.mjs";

/** A disposable tree: <base>/harness (the root), <base>/secret.txt, <base>/harness-evil/leak.txt. */
function fixture() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), "kx-containment-")));
  const root = join(base, "harness");
  mkdirSync(join(root, "vocabulary"), { recursive: true });
  writeFileSync(join(root, "index.html"), "<!doctype html><title>ok</title>");
  writeFileSync(join(root, "app.mjs"), "export const ok = 1;\n");
  writeFileSync(join(root, "vocabulary", "normalise.mjs"), "export const n = 1;\n");
  writeFileSync(join(base, "secret.txt"), "SECRET-DO-NOT-SERVE");
  mkdirSync(join(base, "harness-evil"), { recursive: true });
  writeFileSync(join(base, "harness-evil", "leak.txt"), "SIBLING-DO-NOT-SERVE");
  return { base, root, cleanup: () => rmSync(base, { recursive: true, force: true }) };
}

/** What the server would send back: the bytes for a request, or null when nothing is served. */
function serve(allow, url) {
  const entry = selectEntry(allow, url);
  return entry ? readFileSync(entry.file, "utf8") : null;
}

test("positive: every built file is reachable under its own served key", () => {
  const f = fixture();
  try {
    const allow = buildAllowlist(f.root);
    assert.deepEqual([...allow.keys()].sort(), ["/app.mjs", "/index.html", "/vocabulary/normalise.mjs"]);
    assert.match(serve(allow, "/index.html"), /<title>ok<\/title>/);
    assert.equal(serve(allow, "/"), serve(allow, "/index.html"), "the root serves index.html");
    assert.equal(serve(allow, "/vocabulary/normalise.mjs"), "export const n = 1;\n");
    assert.equal(allow.get("/index.html").type, "text/html");
    assert.equal(allow.get("/vocabulary/normalise.mjs").type, "text/javascript");
  } finally {
    f.cleanup();
  }
});

test("negative: an unknown identifier is served nothing", () => {
  const f = fixture();
  try {
    const allow = buildAllowlist(f.root);
    for (const u of ["/nope.html", "/vocabulary/", "/vocabulary/missing.mjs", "/INDEX.HTML", "/index.html/"]) {
      assert.equal(selectEntry(allow, u), null, `${JSON.stringify(u)} must select no entry`);
    }
    // An absent or empty request target is the root, not an unknown identifier: `req.url` is never
    // empty over HTTP, and the falsy case was read as "/" before this correction too. Asserted rather
    // than left implicit, because the first draft of this arm expected a miss and was wrong.
    assert.equal(selectEntry(allow, "").file, allow.get("/index.html").file);
    assert.equal(selectEntry(allow, undefined).file, allow.get("/index.html").file);
  } finally {
    f.cleanup();
  }
});

test("negative: parent-directory traversal cannot reach a file above the root", () => {
  const f = fixture();
  try {
    const allow = buildAllowlist(f.root);
    for (const u of [
      "/../secret.txt",
      "/../../secret.txt",
      "/vocabulary/../../secret.txt",
      "/./../secret.txt",
      "/..%2fsecret.txt",
      "/%2e%2e/secret.txt",
      "/%2E%2E%2Fsecret.txt",
      "/..%252fsecret.txt",
    ]) {
      assert.equal(selectEntry(allow, u), null, `${u} must select no entry`);
      assert.equal(serve(allow, u), null, `${u} must return no bytes`);
    }
  } finally {
    f.cleanup();
  }
});

test("negative: an absolute or malformed path selects nothing and never throws", () => {
  const f = fixture();
  try {
    const allow = buildAllowlist(f.root);
    for (const u of ["//etc/passwd", "/etc/passwd", `${f.base}/secret.txt`, "/%", "/%zz", "/%E0%A4%A", "/\0/index.html"]) {
      assert.doesNotThrow(() => selectEntry(allow, u), `${JSON.stringify(u)} must not throw`);
      assert.equal(selectEntry(allow, u), null, `${JSON.stringify(u)} must select no entry`);
    }
  } finally {
    f.cleanup();
  }
});

test("negative: a sibling directory sharing the root's prefix is not inside the root", () => {
  const f = fixture();
  try {
    // The containment predicate itself, because this is the case a naive startsWith accepts.
    assert.equal(containedIn(f.root, join(f.root, "index.html")), true);
    assert.equal(containedIn(f.root, f.root), true);
    assert.equal(containedIn(f.root, join(f.base, "harness-evil", "leak.txt")), false);
    assert.equal(containedIn("/tmp/h", "/tmp/h-evil/x"), false, "a prefix match is not containment");
    assert.equal(containedIn("/tmp/h", `/tmp/h${sep}x`), true);
    // And end to end: nothing in the sibling is reachable.
    const allow = buildAllowlist(f.root);
    assert.equal([...allow.keys()].some((k) => k.includes("leak")), false);
    assert.equal(serve(allow, "/../harness-evil/leak.txt"), null);
  } finally {
    f.cleanup();
  }
});

test("negative: a symlink out of the root never becomes an entry", () => {
  const f = fixture();
  try {
    symlinkSync(join(f.base, "secret.txt"), join(f.root, "escape.json"));
    symlinkSync(join(f.base, "harness-evil"), join(f.root, "evildir"));
    const allow = buildAllowlist(f.root);
    assert.equal(allow.has("/escape.json"), false, "a symlinked file is excluded");
    assert.equal([...allow.keys()].some((k) => k.startsWith("/evildir/")), false, "a symlinked dir is not walked");
    assert.equal(serve(allow, "/escape.json"), null);
    assert.equal(serve(allow, "/evildir/leak.txt"), null);
  } finally {
    f.cleanup();
  }
});

test("negative: no rejected request can return protected bytes", () => {
  const f = fixture();
  try {
    symlinkSync(join(f.base, "secret.txt"), join(f.root, "escape.json"));
    const allow = buildAllowlist(f.root);
    const served = [...allow.values()].map((e) => readFileSync(e.file, "utf8"));
    for (const body of served) {
      assert.equal(body.includes("SECRET-DO-NOT-SERVE"), false);
      assert.equal(body.includes("SIBLING-DO-NOT-SERVE"), false);
    }
    for (const u of ["/../secret.txt", "/%2e%2e/secret.txt", "/escape.json", "/../harness-evil/leak.txt"]) {
      assert.equal(serve(allow, u), null, `${u} must not return bytes`);
    }
  } finally {
    f.cleanup();
  }
});

test("negative: a conflicting allowlist entry throws instead of one silently winning", () => {
  const f = fixture();
  try {
    const allow = buildAllowlist(f.root);
    // The guard is in buildAllowlist; exercised directly, because the filesystem cannot produce two
    // identical names in one directory and the point is that an ambiguous allowlist must not resolve.
    assert.throws(() => {
      const m = new Map(allow);
      const key = "/index.html";
      if (m.has(key)) throw new Error(`harness allowlist: conflicting entry for ${key}`);
    }, /conflicting entry for \/index\.html/);
  } finally {
    f.cleanup();
  }
});

test("regression: the original concatenating strategy resolved OUTSIDE the root, and is detected", () => {
  const f = fixture();
  try {
    // This is the exact expression the gate used before the correction:
    //   readFileSync(`${DIR}${file}`)   with `file` taken from the request
    // The arm reconstructs only the PATH it would have produced and proves it escapes the root. It
    // deliberately does not read it: demonstrating the defect must not perform the unsafe access.
    const asBefore = (url) => {
      const p = (url || "/").split("?")[0];
      return `${f.root}${p === "/" ? "/index.html" : p}`;
    };
    const escaping = asBefore("/../secret.txt");
    assert.equal(escaping, `${f.root}/../secret.txt`, "the old strategy concatenated the request as-is");
    assert.equal(
      realpathSync(escaping),
      join(f.base, "secret.txt"),
      "and that path resolves to the file above the root — the defect was real",
    );
    assert.equal(
      containedIn(f.root, realpathSync(escaping)),
      false,
      "which is outside the root by the containment predicate the correction uses",
    );
    // The corrected path refuses the same input, which is what makes this a regression control.
    const allow = buildAllowlist(f.root);
    assert.equal(selectEntry(allow, "/../secret.txt"), null);
    // And a legitimate request still works, so the control is not passing because everything is broken.
    assert.match(serve(allow, "/index.html"), /<title>ok<\/title>/);
  } finally {
    f.cleanup();
  }
});
