/**
 * What ui-consumer-size.mjs accepts as evidence, kept apart from the builds so it can be tested without one.
 * A limit that is not a number, or a page with no JavaScript to weigh, must fail: both compare as "within budget".
 */
const BUILDS = ["single", "shared", "optimized"];
/** The app without KinetixUI, which every other page is compared with. */
export const BASELINE = "none";

/** @returns {string[]} what is wrong with the budget file, given the pages each build must have. */
export function budgetProblems(budgets, pagesByBuild) {
  const problems = [];
  const where = "packages/ui/size-budgets.json";
  for (const build of BUILDS) {
    const pages = pagesByBuild[build].filter((page) => page !== BASELINE);
    const limits = budgets?.[build] ?? {};
    for (const page of pages) {
      const limit = limits[page];
      if (limit === undefined) problems.push(`${build}/${page} has no budget in ${where}`);
      else if (!Number.isInteger(limit) || limit <= 0) problems.push(`${build}/${page} has the budget ${JSON.stringify(limit)} in ${where}; it must be a whole number of bytes above zero`);
    }
    for (const page of Object.keys(limits)) if (!pages.includes(page)) problems.push(`${build}/${page} has a budget but no page`);
  }
  for (const build of Object.keys(budgets ?? {})) if (!BUILDS.includes(build)) problems.push(`${build} has budgets but is not a build`);
  return problems;
}

/**
 * The client JavaScript files of one page, from Next's app build manifest. Throws unless the list has the page's
 * own chunk: Next emits one for every page, so a list without it was not produced by a complete build.
 */
export function pageFiles(manifest, page) {
  const files = manifest?.pages?.[`/${page}/page`]?.filter((file) => file.endsWith(".js")) ?? [];
  if (!files.some((file) => file.includes(`/app/${page}/page-`))) {
    throw new Error(`the build manifest lists no JavaScript of its own for /${page} (${files.length} files in all)`);
  }
  return [...new Set(files)];
}

/** @returns {string[]} pages over their limit, or measured as costing nothing, which no KinetixUI page can. */
export function sizeProblems(build, routes, limits) {
  const problems = [];
  if (!(routes[BASELINE]?.gzip > 0)) problems.push(`${build}/${BASELINE} has no measured size to compare with`);
  for (const [page, { added }] of Object.entries(routes)) {
    if (page === BASELINE) continue;
    if (!(added > 0)) problems.push(`${build}/${page} measured as adding ${added} bytes; the measurement is not valid`);
    else if (!(added <= limits[page])) problems.push(`${build}/${page} adds ${added} bytes, over its limit of ${limits[page]}`);
  }
  return problems;
}
