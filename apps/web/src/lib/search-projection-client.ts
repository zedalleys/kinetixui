import type { SearchProjection } from "./search-projection";

/**
 * The blocks, use cases and component business terms, from the static `/search-index.json` (lib/search-projection.ts),
 * fetched once — when the reader first reaches for the menu — so no page's JavaScript carries them. Until it arrives,
 * or if it never does, the menu is exactly what it was: navigation, docs and theme.
 */
let projection: Promise<SearchProjection | null> | null = null;
export function loadProjection(): Promise<SearchProjection | null> {
  projection ??= fetch("/search-index.json")
    .then((r) => {
      if (!r.ok) throw new Error(`search-index.json: ${r.status}`);
      return r.json() as Promise<SearchProjection>;
    })
    .catch(() => {
      projection = null; // a failed request or an error status: let the next open try again
      return null;
    });
  return projection;
}
/** Test seam: forget a loaded projection. */
export function resetSearchProjectionForTests() {
  projection = null;
}
