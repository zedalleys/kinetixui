/** The library resolves from the parent folder, which scripts/ui-consumer-size.mjs shares between its builds. */
export default {
  outputFileTracingRoot: new URL("..", import.meta.url).pathname,
  experimental: process.env.KX_OPTIMIZE_IMPORTS ? { optimizePackageImports: ["@kinetixui/ui"] } : {},
};
