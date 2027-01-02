#!/usr/bin/env bash
# Isolated integration-validation environment for the dev-only fixture routes.
#
# WHY: two of this milestone's page cases fail because of defects in components another thread
# owns. Confirming that their fixes clear those cases must not mean merging their branches into
# main or into this one, and must not mean editing their files here.
#
# HOW: their change is applied to a THROWAWAY git worktree, and the app's workspace link for each
# affected package is pointed at that worktree for the length of the run. Nothing tracked in the
# primary checkout is written to, `main` is never touched, and the links are restored on exit —
# including on failure or interrupt.
#
#   scripts/fixtures/integration-validate.sh OUTDIR [--patch FILE]... [--ref SHA]...
#
# Two earlier designs for this are worth not repeating:
#   * A second dev server inside the worktree hung indefinitely on its first compile (18 minutes at
#     "Compiling /_not-found", zero CPU) with its dependencies linked in. The primary server, which
#     is already warm, is used instead.
#   * Borrowing node_modules wholesale tested NOTHING: a workspace link such as
#     apps/web/node_modules/@kinetixui/ui -> ../../../../packages/ui resolves against the REAL
#     directory holding it, so every import went back to the unpatched primary checkout while all
#     72 cases still ran and still reported. The run looked normal and measured the wrong source.
set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OUT="${1:?usage: integration-validate.sh OUTDIR [--patch FILE]... [--ref SHA]...}"; shift
PORT="${INTEGRATION_PORT:-3100}"
WORKROOT="$(mktemp -d "${TMPDIR:-/tmp}/kx-integration-XXXXXX")"
WORK="$WORKROOT/tree"
PATCHES=(); REFS=(); RENDER_REFS=()
while [ $# -gt 0 ]; do
  case "$1" in
    --patch) PATCHES+=("$2"); shift 2 ;;
    --ref)   REFS+=("$2");    shift 2 ;;
    # Only the parts of a commit that change what the browser renders. Use it when two branches under
    # validation conflict in a file that has no bearing on rendering — a shared release-notes array,
    # say — so the conflict stays a finding to report rather than something to resolve here.
    --ref-render) RENDER_REFS+=("$2"); shift 2 ;;
    *) echo "unknown argument: $1" >&2; exit 2 ;;
  esac
done
mkdir -p "$OUT"

FLIPPED=()
SAFELIST="$REPO/apps/web/src/integration-utilities.generated.tsx"
restore() {
  rm -f "$SAFELIST"
  for link in ${FLIPPED+"${FLIPPED[@]}"}; do
    name="$(basename "$link")"
    ln -sfn "../../../../packages/$name" "$link"
    echo "restored link    : $link -> $(readlink "$link")"
  done
  pkill -f "next dev -p $PORT" 2>/dev/null || true
  git -C "$REPO" worktree remove --force "$WORK" 2>/dev/null || true
  rm -rf "$WORKROOT" 2>/dev/null || true
  echo "primary tree after : $(git -C "$REPO" status --porcelain | grep -v "^??" | wc -l) tracked path(s) modified"
}
trap restore EXIT

HEAD_SHA="$(git -C "$REPO" rev-parse HEAD)"
echo "base head        : $HEAD_SHA"
test -z "$(git -C "$REPO" status --porcelain | grep -v '^??' || true)" || { echo "primary checkout is dirty; refusing" >&2; exit 3; }
git -C "$REPO" worktree add --detach -q "$WORK" "$HEAD_SHA"
for ref in ${REFS+"${REFS[@]}"}; do git -C "$WORK" cherry-pick -n "$ref"; echo "applied ref      : $ref"; done
for ref in ${RENDER_REFS+"${RENDER_REFS[@]}"}; do
  git -C "$WORK" diff "$ref^" "$ref" -- packages registry apps/web/public/r \
    | git -C "$WORK" apply --whitespace=nowarn
  echo "applied (render) : $ref — $(git -C "$WORK" diff --name-only "$ref^" "$ref" -- packages registry apps/web/public/r | tr '\n' ' ')"
  echo "NOT applied      : $ref — $(git -C "$WORK" diff --name-only "$ref^" "$ref" -- . ':(exclude)packages/*' ':(exclude)registry/*' ':(exclude)apps/web/public/r/*' | tr '\n' ' ')"
done
for p in ${PATCHES+"${PATCHES[@]}"}; do git -C "$WORK" apply --whitespace=nowarn "$p"; echo "applied patch    : $p"; done

CHANGED="$(git -C "$WORK" status --porcelain | awk '{print $2}')"
echo "changed files    :"; echo "$CHANGED" | sed 's/^/                   /'
PKGS="$(echo "$CHANGED" | sed -n 's|^packages/\([^/]*\)/.*|\1|p' | sort -u)"
[ -n "$PKGS" ] || { echo "the change touches no package under packages/; nothing to validate" >&2; exit 4; }

# Tailwind's content globs in apps/web/tailwind.config.ts name `../../packages/ui/src`, an ordinary
# relative path that does NOT follow the workspace link. So the flipped package's markup can carry a
# utility that this app's CSS has no rule for: nothing paints, every focus case fails, and the run
# looks exactly like the fix not working. The utilities the patch introduces are therefore written
# into a file the app's own glob does scan, and their presence is asserted before any case runs.
# Test files are excluded: a regex in an assertion ("focus-visible:ring/.test") looks exactly like a
# class name to any tokenizer, and a token with no CSS rule would block the run for no reason.
TOKENS="$(git -C "$WORK" diff -- 'packages/*' ':(exclude)*test*' ':(exclude)*spec*' \
  | sed -n 's/^+//p' \
  | tr -s ' "'"'"'`,(){}=' '\n' \
  | grep -E '^(group-)?(focus|focus-visible|hover|active|aria-[a-z]+|data-\[[^]]*\]):[a-z0-9:.\/-]+$' \
  | sort -u)"
echo "patch utilities  :"; echo "$TOKENS" | sed 's/^/                   /'
{
  echo "// Generated by scripts/fixtures/integration-validate.sh for one run and deleted afterwards."
  echo "// It exists only so Tailwind emits the utilities the patched package declares; see that script."
  echo "export const INTEGRATION_UTILITIES = ("
  echo "  <span className=\"$(echo $TOKENS)\" />"
  echo ");"
} > "$SAFELIST"

# The app does not import the package's source: `packages/ui/package.json` resolves `@kinetixui/ui`
# to `./dist/index.js`. A patched `src` therefore changes nothing until the package is rebuilt, and
# `next dev` will happily serve the chunk it compiled from the OLD dist out of `.next/cache` — the
# first run of this script measured exactly that and reported both cases still failing. So: build the
# patched package inside the worktree, prove the built file carries the patch, and start the server
# from a cold cache.
for pkg in $PKGS; do
  [ -e "$WORK/node_modules" ] || ln -sfn "$REPO/node_modules" "$WORK/node_modules"
  [ -e "$WORK/packages/$pkg/node_modules" ] || ln -sfn "$REPO/packages/$pkg/node_modules" "$WORK/packages/$pkg/node_modules"
  ( cd "$WORK/packages/$pkg" && npm run --silent build ) > "$OUT/build-$pkg.log" 2>&1 \
    || { echo "building @kinetixui/$pkg from the patched source failed; see $OUT/build-$pkg.log" >&2; exit 8; }
  echo "rebuilt          : @kinetixui/$pkg ($(wc -c < "$WORK/packages/$pkg/dist/index.js") bytes)"
  for t in $TOKENS; do
    grep -qF "$t" "$WORK/packages/$pkg/dist/index.js" \
      || { echo "the rebuilt @kinetixui/$pkg does not contain $t; the patch did not reach the build" >&2; exit 9; }
  done
  echo "build carries    : $(echo $TOKENS)"
done

pkill -f "next dev -p $PORT" 2>/dev/null || true
sleep 2
rm -rf "$REPO/apps/web/.next"
for pkg in $PKGS; do
  link="$REPO/apps/web/node_modules/@kinetixui/$pkg"
  [ -L "$link" ] || { echo "no workspace link for $pkg; refusing" >&2; exit 5; }
  FLIPPED+=("$link")
  ln -sfn "$WORK/packages/$pkg" "$link"
  echo "flipped link     : @kinetixui/$pkg -> $(readlink -f "$link")"
done

( cd "$REPO/apps/web" && KINETIX_FIXTURES=1 npx next dev -p "$PORT" -H 127.0.0.1 > "$OUT/server.log" 2>&1 & )
ready=""
for _ in $(seq 1 240); do
  sleep 3
  [ "$(curl -s -m 10 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/fixtures/tokens")" = "200" ] && { ready=1; break; }
done
[ -n "$ready" ] || { echo "server never became ready; no cases were run" >&2; exit 6; }
echo "server           : http://127.0.0.1:$PORT (serving the worktree's packages)"

# Proof that the patched source is what the server is actually compiling, printed BEFORE any case
# runs, so a run against the wrong source cannot be mistaken for a result.
for pkg in $PKGS; do
  echo "resolves to      : @kinetixui/$pkg -> $(readlink -f "$REPO/apps/web/node_modules/@kinetixui/$pkg")"
done

PLAYWRIGHT_CHROMIUM_PATH="${PLAYWRIGHT_CHROMIUM_PATH:-/opt/pw-browsers/chromium}" \
  node "$REPO/scripts/fixtures/css-utilities-present.mjs" "http://127.0.0.1:$PORT/fixtures/onboarding" $TOKENS \
  || { echo "the patched source's utilities have no CSS rule; no case was run" >&2; exit 7; }

BASE="http://127.0.0.1:$PORT" PLAYWRIGHT_CHROMIUM_PATH="${PLAYWRIGHT_CHROMIUM_PATH:-/opt/pw-browsers/chromium}" \
  node "$REPO/scripts/fixtures/verify-fixture-pages.mjs" "$OUT" \
  /fixtures/tokens /fixtures/motion /fixtures/create-studio /fixtures/create-studio/workspace \
  /fixtures/industry/healthcare /fixtures/onboarding
