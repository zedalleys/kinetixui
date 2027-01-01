/**
 * codex-review-evidence.mjs — which Codex reviews completed, and whether one covers the head.
 *
 * AGENTS.md names the only two things that count: a `codex-review-receipt:v1` whose
 * **Reviewed commit:** is the head, and a `codex-review-state:v1` whose `commit_sha` is the head AND
 * whose `status` is `completed`. A block that merely mentions the head proves neither: a running or
 * failed review names it too. Receipts print an abbreviated commit, so that one is matched as a
 * prefix. Only the bot's own text counts, because people quote these markers when they ask for a
 * review.
 */
const BOT = "chatgpt-codex-connector[bot]";
const RECEIPT = /codex-review-receipt:v1/;
const REVIEWED_COMMIT = /\*\*Reviewed commit:\*\*\s*`([0-9a-f]{7,40})`/;
const STATE = /<!--\s*codex-review-state:v1\s+(\{.*\})\s*-->/;

/** @param items issue comments and review objects, as the API returns them
 *  @returns "current" | "stale" | "incomplete" | "none" */
export function codexReviewStatus(items, head) {
  const completed = [];
  let marked = false;
  for (const item of items) {
    if (item.user?.login !== BOT) continue;
    const body = item.body ?? "";
    if (RECEIPT.test(body)) {
      marked = true;
      const commit = REVIEWED_COMMIT.exec(body)?.[1];
      if (commit) completed.push(commit);
    }
    const state = STATE.exec(body);
    if (state) {
      marked = true;
      let review = null;
      try { review = JSON.parse(state[1]).code_review; } catch { /* unreadable is not completed */ }
      if (review?.status === "completed" && review.commit_sha) completed.push(review.commit_sha);
    }
  }
  if (completed.some((commit) => head.startsWith(commit))) return "current";
  if (completed.length) return "stale";
  return marked ? "incomplete" : "none";
}
