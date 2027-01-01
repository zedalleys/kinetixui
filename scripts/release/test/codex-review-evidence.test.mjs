import assert from "node:assert/strict";
import { test } from "node:test";
import { codexReviewStatus } from "../../codex-review-evidence.mjs";

const HEAD = "7c0f21213488b0a5c02e226a4e77e16e2c9109c8";
const OLD = "c88f6035f9c4179a57ff943107fb33e500f6bada";
const bot = (body) => ({ user: { login: "chatgpt-codex-connector[bot]" }, body });
const state = (commit_sha, status) =>
  bot(`<!-- summary -->\n<!-- codex-review-state:v1 ${JSON.stringify({ code_review: { commit_sha, status }, security_review: { commit_sha: null, status: null } })} -->\n\ntext`);
const receipt = (commit) => bot(`<!-- codex-review-receipt:v1 -->\n\n**Reviewed commit:** \`${commit}\``);

test("a running or failed review at the head is not a current review", () => {
  assert.equal(codexReviewStatus([state(HEAD, "running")], HEAD), "incomplete");
  assert.equal(codexReviewStatus([state(HEAD, "failed")], HEAD), "incomplete");
});

test("a completed state or a receipt at the head is current", () => {
  assert.equal(codexReviewStatus([state(HEAD, "completed")], HEAD), "current");
  assert.equal(codexReviewStatus([receipt(HEAD.slice(0, 10))], HEAD), "current");
});

test("a state must name the full commit, so a shortened or malformed one proves nothing", () => {
  assert.equal(codexReviewStatus([state(HEAD.slice(0, 10), "completed")], HEAD), "incomplete");
  assert.equal(codexReviewStatus([state("7", "completed")], HEAD), "incomplete");
  assert.equal(codexReviewStatus([state(7, "completed")], HEAD), "incomplete");
});

test("a completed review of another commit is stale, even while one runs at the head", () => {
  assert.equal(codexReviewStatus([receipt(OLD.slice(0, 10)), state(HEAD, "running")], HEAD), "stale");
  assert.equal(codexReviewStatus([state(OLD, "completed")], HEAD), "stale");
});

test("a person quoting the markers is not evidence, and neither is an unreadable state", () => {
  assert.equal(codexReviewStatus([{ ...receipt(HEAD), user: { login: "someone" } }], HEAD), "none");
  assert.equal(codexReviewStatus([bot("<!-- codex-review-state:v1 {broken} -->")], HEAD), "incomplete");
  assert.equal(codexReviewStatus([bot('<!-- codex-review-state:v1 {"code_review": -->')], HEAD), "incomplete");
  assert.equal(codexReviewStatus([], HEAD), "none");
});
