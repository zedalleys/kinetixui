/**
 * path-containment.test.ts — the controls for the Create Studio static-file servers' root.
 *
 * Two test-only servers (`consumer-harness.ts` and `fixtures.test.ts`) built their path as
 * `join(root, decodeURIComponent(request.url))`. CodeQL raised it as high "uncontrolled data used in
 * path expression", and it was right: `..` walked out of the served directory. Both bind 127.0.0.1,
 * which narrows who can ask and changes nothing about the answer, so the binding is not treated here
 * as the mitigation.
 *
 * Containment was first a helper, then moved to sit immediately before the read. Both were effective
 * at runtime and neither closed the alert, because a request value still reached a path expression.
 * So the request no longer reaches one: `buildAllowlist` walks the root and records every regular
 * file under the URL it answers, and `requestKey` turns a request into a map key by string work
 * alone. A request SELECTS an entry or misses. These arms are arranged around that:
 *
 *   - served arms drive the real `serve()` over a raw socket, because an allowlist that is correct in
 *     isolation proves nothing if the handler does not use it;
 *   - allowlist arms read the map itself, which is the thing that decides what can be opened;
 *   - and one hostility control proves the inputs really do escape under the ORIGINAL algorithm, as
 *     pure path arithmetic — no server, no file read, nothing unsafe executed.
 *
 * `fetch` is deliberately not used for the escape arms: it NORMALISES the path before sending, so
 * `/../secret.txt` arrives as `/secret.txt` and the arm tests the client instead of the server. An
 * earlier draft made exactly that mistake and passed.
 */
import { describe, expect, it } from "vitest";
import { connect } from "node:net";
import { mkdtempSync, mkdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { ALLOWLIST_LIMIT, buildAllowlist, requestKey, serve } from "./consumer-harness";

/** A disposable tree: a root with real files, a secret above it, and a sibling sharing the root's name prefix. */
function fixture() {
  const parent = mkdtempSync(join(tmpdir(), "containment-"));
  const root = join(parent, "site");
  mkdirSync(root);
  writeFileSync(join(root, "index.html"), "<!doctype html><title>served</title>");
  mkdirSync(join(root, "nested"));
  writeFileSync(join(root, "nested", "deep.js"), "export const ok = 1;");
  writeFileSync(join(parent, "secret.txt"), "SECRET-de6f0a1c");
  mkdirSync(join(parent, "site-evil"));
  writeFileSync(join(parent, "site-evil", "index.html"), "SECRET-sibling");
  return { parent, root };
}

/** Every request the arms below treat as hostile, each with what it is probing. */
const ESCAPES = [
  ["/../secret.txt", "parent-directory traversal"],
  ["/nested/../../secret.txt", "traversal after a legitimate segment"],
  ["/%2e%2e/secret.txt", "encoded traversal"],
  ["/%2E%2E%2Fsecret.txt", "encoded traversal, upper case, encoded separator"],
  ["/....//secret.txt", "a quadruple-dot segment, which is a directory name and not a traversal"],
  ["/%", "malformed percent-encoding"],
  ["/%zz/secret.txt", "an invalid escape sequence"],
  ["/../site-evil/index.html", "a sibling directory sharing the root's name prefix"],
] as const;

/**
 * A request sent down a socket, byte for byte, so the server receives the path as written.
 * HTTP/1.0 on purpose: 1.1 answers a close-delimited body with chunked transfer encoding, and the
 * chunk framing would land inside the asserted body.
 */
async function rawGet(port: number, path: string) {
  return new Promise<{ status: number; body: string }>((settle, fail) => {
    const socket = connect(port, "127.0.0.1", () => {
      socket.write(`GET ${path} HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n`);
    });
    let raw = "";
    socket.setEncoding("utf8");
    socket.on("data", (chunk) => { raw += chunk; });
    socket.on("error", fail);
    socket.on("end", () => {
      settle({
        status: Number(raw.split("\r\n")[0].split(" ")[1]),
        body: raw.slice(raw.indexOf("\r\n\r\n") + 4),
      });
    });
  });
}

const portOf = (origin: string) => Number(new URL(origin).port);

describe("the test servers' static-file root is an allowlist", () => {
  it("serves what is inside the root: the implicit index, an explicit file, a nested path, a query string", async () => {
    const { root } = fixture();
    const site = await serve(root);
    try {
      for (const [path, expected] of [["/", "served"], ["/index.html", "served"], ["/nested/deep.js", "export const ok"], ["/nested/deep.js?v=2", "export const ok"]] as const) {
        const answer = await rawGet(portOf(site.origin), path);
        expect(answer.status, `${path} must be served`).toBe(200);
        expect(answer.body).toContain(expected);
      }
    } finally {
      await site.close();
    }
  });

  it("refuses every escape over HTTP, and discloses nothing when it does", async () => {
    const { parent, root } = fixture();
    const secret = readFileSync(join(parent, "secret.txt"), "utf8");
    const site = await serve(root);
    try {
      for (const [path, probing] of ESCAPES) {
        const answer = await rawGet(portOf(site.origin), path);
        expect(answer.status, `${path} (${probing}) must not be served`).toBe(404);
        // Not merely a non-200: no trace of the protected contents, and the same body a miss gets,
        // so a refusal and a miss are indistinguishable from outside.
        expect(answer.body, `${path} must not disclose the file`).not.toContain(secret);
        expect(answer.body, `${path} must not disclose the sibling`).not.toContain("SECRET-sibling");
        expect(answer.body.trim(), `${path} must answer exactly like a miss`).toBe("not found");
      }
    } finally {
      await site.close();
    }
  });

  it("refuses an unknown identifier over HTTP, exactly as it refuses a hostile one", async () => {
    const { root } = fixture();
    const site = await serve(root);
    try {
      for (const path of ["/missing.html", "/nested/missing.js", "/nested"]) {
        const answer = await rawGet(portOf(site.origin), path);
        expect(answer.status, `${path} is not an entry`).toBe(404);
        expect(answer.body.trim()).toBe("not found");
      }
    } finally {
      await site.close();
    }
  });

  it("enumerates only the intended root: exactly the files in it, each by its real path", () => {
    const { root } = fixture();
    const allowed = buildAllowlist(root);
    expect([...allowed.keys()].sort()).toEqual(["/index.html", "/nested/deep.js"]);
    // The same resolution `buildAllowlist` performs (`consumer-harness.ts`: `realpathSync(resolve(root))`),
    // because every `entry.file` is a real path. `resolve` alone compares a real path against a possibly
    // symlinked one: on darwin `mkdtempSync(tmpdir())` returns `/var/folders/\u2026`, and `/var` is a symlink
    // to `private/var`, so the prefix never matched and the case failed on macOS for that reason alone.
    const realRoot = realpathSync(resolve(root));
    for (const [key, entry] of allowed) {
      // Every servable path came from the walk, and every one of them is under the root.
      expect(entry.file.startsWith(realRoot + sep), `${key} -> ${entry.file}`).toBe(true);
    }
    expect(allowed.size).toBeLessThanOrEqual(ALLOWLIST_LIMIT);
  });

  it("gives no hostile or malformed request a key that the allowlist holds", () => {
    const { root } = fixture();
    const allowed = buildAllowlist(root);
    for (const [path, probing] of ESCAPES) {
      const key = requestKey(path);
      // Either it decodes to nothing selectable, or it selects nothing. Never a file.
      if (key !== null) {
        expect(allowed.has(key), `${path} (${probing}) must select no entry`).toBe(false);
      }
    }
    // Malformed encoding and a NUL byte fail before any lookup, rather than failing a comparison.
    expect(requestKey("/%")).toBeNull();
    expect(requestKey("/index.html\0.css")).toBeNull();
    // And a request contributes a key only: `/` is the index, a query is dropped.
    expect(requestKey("/")).toBe("/index.html");
    expect(requestKey("/nested/deep.js?v=2")).toBe("/nested/deep.js");
  });

  it("treats an absolute-looking request as an identifier, not as a filesystem path", async () => {
    const { root } = fixture();
    // The key is the string itself; nothing joins it to a root, so there is no path to point at /etc.
    expect(requestKey("/etc/passwd")).toBe("/etc/passwd");
    expect(buildAllowlist(root).has("/etc/passwd")).toBe(false);
    const site = await serve(root);
    try {
      const answer = await rawGet(portOf(site.origin), "/etc/passwd");
      expect(answer.status).toBe(404);
      expect(answer.body).not.toContain("root:");
    } finally {
      await site.close();
    }
  });

  it("never records a symlink that points out of the root, so no request can reach it", async () => {
    const { parent, root } = fixture();
    symlinkSync(join(parent, "secret.txt"), join(root, "escape.txt"));
    symlinkSync(join(parent, "site-evil"), join(root, "evil"));
    const allowed = buildAllowlist(root);
    // Lexically "<root>/escape.txt" is inside the root; only the real path knows it is not. The walk
    // canonicalises each entry, so the escaping link is absent from the map rather than refused at
    // request time — there is no check for a request to defeat.
    expect(allowed.has("/escape.txt")).toBe(false);
    expect(allowed.has("/evil/index.html")).toBe(false);
    expect([...allowed.keys()].sort()).toEqual(["/index.html", "/nested/deep.js"]);
    const site = await serve(root);
    try {
      for (const path of ["/escape.txt", "/evil/index.html"]) {
        const answer = await rawGet(portOf(site.origin), path);
        expect(answer.status, path).toBe(404);
        expect(answer.body).not.toContain("SECRET");
      }
    } finally {
      await site.close();
    }
  });

  it("keeps the walk finite and unambiguous when links point back inside the root", () => {
    const { root } = fixture();
    symlinkSync(root, join(root, "loop"));              // a cycle
    symlinkSync(join(root, "index.html"), join(root, "alias.html")); // an in-root alias
    const allowed = buildAllowlist(root);
    // The cycle terminates (the visited set is keyed on real paths), and the alias resolves to the
    // file it points at, so it answers under that file's own key and creates no second entry. A key
    // two different files would answer is dropped by `buildAllowlist`; in-root links cannot make one,
    // which is why that branch has no arm of its own here.
    expect([...allowed.keys()].sort()).toEqual(["/index.html", "/nested/deep.js"]);
    expect(allowed.size).toBeLessThanOrEqual(ALLOWLIST_LIMIT);
  });

  /**
   * The control on the controls, and the reason the arms above are not vacuous.
   *
   * It reproduces the ORIGINAL algorithm — `join(root, decodeURIComponent(path))` — as pure path
   * arithmetic and requires each request to land OUTSIDE the root under it. No server is started
   * and no file is opened, so nothing unsafe runs in an ordinary test execution; the defect is
   * demonstrated by where the old algorithm points, which is the whole of what made it a defect.
   *
   * Without this arm, every 404 above could be explained by a request that was unservable anyway.
   */
  it("hostility control: each request really does escape the root under the original algorithm", () => {
    const { root } = fixture();
    const base = resolve(root);
    const naive = (path: string) => {
      // The original line, verbatim in behaviour, as a string computation only.
      try {
        return join(base, decodeURIComponent(path.split("?")[0]));
      } catch {
        return null; // "/%" did not even decode — hostile in its own way, and refused above.
      }
    };
    let escaped = 0;
    for (const [path, probing] of ESCAPES) {
      const naivePath = naive(path);
      if (naivePath === null) continue; // the malformed-encoding case
      const inside = naivePath === base || naivePath.startsWith(base + sep);
      if (!inside) {
        escaped += 1;
      } else {
        // It stays inside the root lexically, so it must be a case that is hostile for another
        // reason — the sibling-prefix or the invalid-escape arm — and never a request that was
        // simply harmless.
        expect([
          "a sibling directory sharing the root's name prefix",
          "an invalid escape sequence",
          "a quadruple-dot segment, which is a directory name and not a traversal",
        ], `${path} (${probing}) neither escapes nor is a known non-traversal case`).toContain(probing);
      }
    }
    // The traversal cases must really traverse, or the arms above prove nothing.
    //
    // This arm has already earned its place once: "/....//secret.txt" was in the list labelled as a
    // normalisation trick, and it is not one. `join` reads "...." as an ordinary directory name, so
    // the request stays inside the root and is refused for being absent rather than for escaping.
    // The label is now accurate. A list of "attacks" nobody checked would have inflated this count.
    expect(escaped).toBeGreaterThanOrEqual(5);
  });
});
