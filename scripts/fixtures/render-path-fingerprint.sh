#!/usr/bin/env bash
# What a fixture-route validation of another branch actually depends on.
#
# The /fixtures routes exercise rendered components. A branch's changeset files and its entries in
# release/notes/*.json cannot change what a browser paints, and those are exactly the files the
# 0.28.0-to-0.28.1 correction moves. So a validation can be carried across that correction instead of
# re-run — but only against a fingerprint taken BEFORE it, of the paths that do affect rendering.
#
#   render-path-fingerprint.sh <ref>...        prints one line per ref: sha256 of its render diff
#
# Compare the output before and after the correction. Identical lines mean the measurement still holds
# at the new heads and says so falsifiably. A changed line means re-run the suite; it does not mean the
# correction was wrong.
set -euo pipefail
PATHS=(packages registry apps/web/public/r)
for ref in "$@"; do
  sha="$(git rev-parse "$ref")"
  printf '%s  %s  %s\n' \
    "$(git diff "$sha^" "$sha" -- "${PATHS[@]}" | sha256sum | cut -d' ' -f1)" \
    "${sha:0:8}" \
    "$(git diff --name-only "$sha^" "$sha" -- "${PATHS[@]}" | tr '\n' ' ')"
done
