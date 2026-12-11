/**
 * path-containment.test.ts — the controls for the M5.19-A3 security correction.
 *
 * Two test-only static servers (`consumer-harness.ts` and `fixtures.test.ts`) built their file path
 * as `join(root, decodeURIComponent(request.url))`. CodeQL raised it as two high "uncontrolled data
 * used in path expression" alerts on #688, and it was right: the request path is attacker-controlled
 * and `..` walks out of the root. The servers bind 127.0.0.1, which narrows who can ask and changes
 * nothing about the answer, so this file does not treat the binding as mitigation.
 *
 * The arms are deliberately of two kinds. The unit arms drive `resolveWithin` directly, because that
 * is where the decision lives and a table is the honest way to cover encoding, normalisation and
 * prefix cases. The served arms drive the real `serve()` over HTTP, because a helper that is correct
 * in isolation proves nothing if the handler does not call it. And the last arm is a control on the
 * controls: it rebuilds the ORIGINAL vulnerable handler and requires the same request to succeed
 * against it, so a rejection above can never be an artefact of a request that was malformed anyway.
 */
import { describe, expect, it } from "vitest";
import { createServer } from "node:http";
import { connect } from "node:net";
import { mkdtempSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { resolveWithin, serve } from "./consumer-harness";

/** A disposable tree: a root with one real file, a secret beside it, and a sibling whose name shares the root's prefix. */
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

async function get(origin: string, path: string) {
  const response = await fetch(`${origin}${path}`, { redirect: "manual" });
  return { status: response.status, body: await response.text() };
}

/**
 * A request sent down a socket, byte for byte.
 *
 * This exists because `fetch` NORMALISES the path before it is sent: ask undici for
 * `/../secret.txt` and the server receives `/secret.txt`. Every dot-segment arm written with
 * `fetch` therefore passes whether or not the server is contained — it is testing the client. The
 * first draft of this file made exactly that mistake, and the regression control below is what
 * caught it, by failing when the deliberately vulnerable server did not leak.
 */
async function rawGet(port: number, path: string) {
  return new Promise<{ status: number; body: string }>((settle, fail) => {
    const socket = connect(port, "127.0.0.1", () => {
      // HTTP/1.0 on purpose: 1.1 answers a close-delimited body with chunked transfer encoding, and
      // the chunk framing ("9\r\nnot found\r\n0\r\n\r\n") then shows up inside the asserted body.
      socket.write(`GET ${path} HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n`);
    });
    let raw = "";
    socket.setEncoding("utf8");
    socket.on("data", (chunk) => { raw += chunk; });
    socket.on("error", fail);
    socket.on("end", () => {
      const status = Number(raw.split("\r\n")[0].split(" ")[1]);
      const body = raw.slice(raw.indexOf("\r\n\r\n") + 4);
      settle({ status, body });
    });
  });
}

/** The port behind a `serve()` origin, for the raw requests above. */
function portOf(origin: string) {
  return Number(new URL(origin).port);
}

describe("the test servers' static-file root is contained", () => {
  it("serves what is inside the root, including nested paths and the implicit index", async () => {
    const { root } = fixture();
    const site = await serve(root);
    try {
      const index = await get(site.origin, "/");
      expect(index.status).toBe(200);
      expect(index.body).toContain("served");

      const explicit = await get(site.origin, "/index.html");
      expect(explicit.status).toBe(200);
      expect(explicit.body).toContain("served");

      const nested = await get(site.origin, "/nested/deep.js");
      expect(nested.status).toBe(200);
      expect(nested.body).toContain("export const ok");

      // A query string is not part of the path, and must not turn a real file into a miss.
      const queried = await get(site.origin, "/nested/deep.js?v=2");
      expect(queried.status).toBe(200);
    } finally {
      await site.close();
    }
  });

  it("refuses every escape over HTTP, and discloses nothing when it does", async () => {
    const { parent, root } = fixture();
    const secret = readFileSync(join(parent, "secret.txt"), "utf8");
    const site = await serve(root);
    try {
      const escapes = [
        "/../secret.txt",                 // parent-directory traversal
        "/nested/../../secret.txt",       // traversal after a legitimate segment
        "/%2e%2e/secret.txt",             // encoded traversal
        "/%2E%2E%2Fsecret.txt",           // encoded traversal, upper case, encoded separator
        "/....//secret.txt",              // a normalisation trick
        "/%",                             // malformed percent-encoding
        "/%zz/secret.txt",                // invalid escape sequence
        "/../site-evil/index.html",       // the sibling whose name shares the root's prefix
      ];
      for (const path of escapes) {
        // Raw, so the server receives the path as written. See `rawGet`.
        const answer = await rawGet(portOf(site.origin), path);
        expect(answer.status, `${path} must not be served`).toBe(404);
        // The point of the arm: not merely a non-200, but no sign of the file's contents.
        expect(answer.body, `${path} must not disclose the file`).not.toContain(secret);
        expect(answer.body.trim(), `${path} must answer exactly like a miss`).toBe("not found");
      }
    } finally {
      await site.close();
    }
  });

  it("treats an absolute request path as relative to the root, never as a filesystem path", () => {
    const { root } = fixture();
    // "/etc/passwd" must become "<root>/etc/passwd" — which does not exist — and never "/etc/passwd".
    expect(resolveWithin(root, "/etc/passwd")).toBe(join(resolve(root), "etc", "passwd"));
    expect(resolveWithin(root, "/etc/passwd")).not.toBe("/etc/passwd");
  });

  it("does not accept a sibling directory whose name begins with the root's name", () => {
    const { parent, root } = fixture();
    // The classic off-by-one: a bare `startsWith(root)` would let "<parent>/site-evil" through.
    expect(resolveWithin(root, "/../site-evil/index.html")).toBeNull();
    expect(resolveWithin(join(parent, "site"), "/../site-evil/")).toBeNull();
  });

  it("refuses a symlink that points out of the root, which path resolution alone cannot see", () => {
    const { parent, root } = fixture();
    symlinkSync(join(parent, "secret.txt"), join(root, "escape.txt"));
    // Lexically "<root>/escape.txt" is inside the root; only realpath knows it is not.
    expect(resolveWithin(root, "/escape.txt")).toBeNull();
  });

  it("accepts the root itself and rejects a NUL byte", () => {
    const { root } = fixture();
    expect(resolveWithin(root, "/")).toBe(resolve(root));
    expect(resolveWithin(root, "/index.html\0.css")).toBeNull();
  });

  /**
   * The control on the controls. Without this arm, every rejection above could be explained by the
   * request being unservable for some unrelated reason. This rebuilds the handler exactly as it was
   * before the correction and requires the escape to SUCCEED, which is what makes the arms above
   * evidence of containment rather than evidence of a 404-prone server.
   */
  it("regression control: the original handler really did serve a file outside the root", async () => {
    const { parent, root } = fixture();
    const secret = readFileSync(join(parent, "secret.txt"), "utf8");
    const vulnerable = createServer((request, response) => {
      const file = join(root, (request.url ?? "/") === "/" ? "index.html" : decodeURIComponent((request.url ?? "/").split("?")[0]));
      try {
        // Read BEFORE the headers, as `consumer-harness.ts` did: writing them first and then
        // throwing on a directory is an ERR_HTTP_HEADERS_SENT crash, which would make this control
        // fail for a reason that has nothing to do with containment.
        const body = readFileSync(file);
        response.writeHead(200);
        response.end(body);
      } catch {
        response.writeHead(404).end("not found");
      }
    });
    await new Promise<void>((ready) => vulnerable.listen(0, "127.0.0.1", ready));
    const port = (vulnerable.address() as { port: number }).port;
    try {
      const leaked = await rawGet(port, "/../secret.txt");
      expect(leaked.status).toBe(200);
      expect(leaked.body).toContain(secret);

      // And the corrected server, same fixture, same request: refused.
      const site = await serve(root);
      try {
        const refused = await rawGet(portOf(site.origin), "/../secret.txt");
        expect(refused.status).toBe(404);
        expect(refused.body).not.toContain(secret);
      } finally {
        await site.close();
      }
    } finally {
      await new Promise<void>((done) => vulnerable.close(() => done()));
    }
  });
});
