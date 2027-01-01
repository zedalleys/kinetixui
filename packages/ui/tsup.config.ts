import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "tsup";

/**
 * One output module per source module, behind the one public entry.
 *
 * Bundlers include or drop whole modules. When every component was concatenated into `dist/index.js`, one
 * `Button` made that file reachable, and with it the imports of every other component. Keeping the module
 * graph lets `sideEffects: false` do its job, and consumers change nothing: `.` is still the only entry.
 *
 * Every file is its own esbuild entry, which is also what keeps each `"use client"` directive: esbuild
 * preserves a directive on an entry point and drops it from anything it bundles into another file or chunk.
 */
const src = fileURLToPath(new URL("./src/", import.meta.url));

const modules = (dir: string) =>
  readdirSync(`${src}${dir}`)
    .filter((file) => /\.tsx?$/.test(file) && !/\.(test|stories)\.tsx?$/.test(file))
    .map((file) => `src/${dir}/${file}`);

export default defineConfig({
  entry: ["src/index.ts", ...modules("components"), ...modules("lib")],
  outDir: "dist",
  format: "esm",
  // Declarations stay one file. No subpath is exported, so nothing could resolve a second one.
  dts: { entry: "src/index.ts" },
  // A renamed or deleted component must not leave its old module behind in the tarball.
  clean: true,
  splitting: false,
  external: ["react", "react-dom"],
  esbuildPlugins: [
    {
      name: "keep-module-graph",
      setup(build) {
        // Node's ESM resolver needs the extension that the source leaves out.
        build.onResolve({ filter: /^\.\.?\// }, ({ path, kind }) =>
          kind === "entry-point" ? undefined : { path: `${path}.js`, external: true },
        );
      },
    },
  ],
});
