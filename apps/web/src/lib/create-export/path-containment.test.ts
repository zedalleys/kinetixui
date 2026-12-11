/**
 * path-containment.test.ts — the controls for the Create Studio static-file containment.
 *
 * Two test-only servers (`consumer-harness.ts` and `fixtures.test.ts`) built their path as
 * `join(root, decodeURIComponent(request.url))`. CodeQL raised it as high "uncontrolled data used in
 * path expression", and it was right: `..` walked out of the served directory. Both bind 127.0.0.1,
 * which narrows who can ask and changes nothing about the answer, so the binding is not treated here
 * as the mitigation.
 *
 * Containment now lives in `readWithin`, at the read itself — the path is resolved, compared, and
 * then that same resolved value is opened, with no second resolution in between. These arms are
 * arranged around that boundary:
 *
 *   - served arms drive the real `serve()` over a raw socket, because a helper that is correct in
 *     isolation proves nothing if the handler does not call it;
 *   - boundary arms drive `readWithin` directly, since it is the function that both decides and
 *     reads;
 *   - and one hostility control proves the inputs really do escape under the ORIGINAL algorithm,
 *     as pure path arithmetic — no server, no file read, nothing unsafe executed.
 *
 * `fetch` is deliberately not used for the escape arms: it NORMALISES the path before sending, so
 * `/../secret.txt` arrives as `/secret.txt` and the arm tests the client instead of the server. An
 * earlier draft made exactly that mistake and passed.
 */
import { describe, expect, it } from "vitest";
import { connect } from "node:net";
import { mkdtempSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { readWithin, resolveWithin, serve } from "./consumer-harness";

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

describe("the test servers' static-file root is contained", () => {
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

  it("refuses every escape at the read boundary itself, where the file is opened", () => {
    const { root } = fixture();
    for (const [path, probing] of ESCAPES) {
      expect(readWithin(root, path), `${path} (${probing}) must not be read`).toBeNull();
    }
    // And the boundary does serve what is legitimately inside the root.
    const index = readWithin(root, "/index.html");
    expect(index).not.toBeNull();
    expect(index?.body.toString()).toContain("served");
  });

  it("treats an absolute request path as relative to the root, never as a filesystem path", () => {
    const { root } = fixture();
    expect(resolveWithin(root, "/etc/passwd")).toBe(join(resolve(root), "etc", "passwd"));
    expect(resolveWithin(root, "/etc/passwd")).not.toBe("/etc/passwd");
    // Nothing is there, so the read refuses it too — but for containment, not for absence alone.
    expect(readWithin(root, "/etc/passwd")).toBeNull();
  });

  it("refuses a symlink that points out of the root, which path resolution alone cannot see", () => {
    const { parent, root } = fixture();
    symlinkSync(join(parent, "secret.txt"), join(root, "escape.txt"));
    // Lexically "<root>/escape.txt" is inside the root; only the real path knows it is not. The
    // read boundary resolves first and opens the resolved value, so there is no window between the
    // check and the open for the link to be followed elsewhere.
    expect(resolveWithin(root, "/escape.txt")).toBeNull();
    expect(readWithin(root, "/escape.txt")).toBeNull();
  });

  it("accepts the root itself, and refuses a NUL byte", () => {
    const { root } = fixture();
    expect(resolveWithin(root, "/")).toBe(resolve(root));
    expect(resolveWithin(root, "/index.html\0.css")).toBeNull();
    expect(readWithin(root, "/index.html\0.css")).toBeNull();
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
