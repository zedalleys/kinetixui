/**
 * build.mjs — assemble the development-only discovery harness into a directory of static files.
 *
 *   node scripts/create-discovery/harness/build.mjs [--out <dir>]
 *
 * Development only, by construction: it is not a route, not a page of apps/web, not in any site build and
 * not reachable from the website's navigation. It writes a directory you open with a static file server.
 *
 * It introduces no dependency and no bundler. The harness page imports `../engine.mjs` — the SAME module the
 * test suite runs — directly as an ES module, so what a reader sees in the browser cannot drift from what the
 * suite asserts. The corpus arrives as the frozen fixture, copied verbatim.
 *
 * The page is painted by KinetixUI's own shipped stylesheets, copied unmodified:
 *   packages/tokens/dist/web/globals.css   + .dark      the semantic token contract
 *   packages/tokens/dist/web/extras.css    + .dark      elevation and the type ramp
 *   packages/ui-angular/src/styles.css                  the component classes (.kx-btn, .kx-card, .kx-input…)
 *
 * HONEST LIMITATION, stated here and on the page: the harness uses the component CLASS contract that
 * @kinetixui/angular publishes; it does not instantiate Angular or React components. So what it renders is
 * evidence about this harness's layout, keyboard behaviour, RTL and dark mode — never evidence about any
 * component's framework implementation. That distinction is the whole point of the verification ladder.
 */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const HERE = fileURLToPath(new URL(".", import.meta.url));
const argOut = process.argv.indexOf("--out");
const OUT = argOut > -1 ? process.argv[argOut + 1] : `${ROOT}.create-discovery-harness`;

mkdirSync(OUT, { recursive: true });

const SHEETS = [
  ["packages/tokens/dist/web/globals.css", "globals.css"],
  ["packages/tokens/dist/web/globals.dark.css", "globals.dark.css"],
  ["packages/tokens/dist/web/extras.css", "extras.css"],
  ["packages/tokens/dist/web/extras.dark.css", "extras.dark.css"],
  ["packages/ui-angular/src/styles.css", "kinetixui.css"],
];
for (const [from, to] of SHEETS) copyFileSync(`${ROOT}${from}`, `${OUT}/${to}`);
copyFileSync(`${ROOT}scripts/create-discovery/engine.mjs`, `${OUT}/engine.mjs`);
copyFileSync(`${ROOT}scripts/create-discovery/fixtures/corpus.fixture.json`, `${OUT}/corpus.json`);
// The purpose vocabulary and the pure module that attaches it. `normalise.mjs` is the SAME file the test
// suite imports; it holds no `node:fs` import precisely so it can be served to a browser unchanged, and
// the loader that does read files (`load.mjs`) is deliberately not copied.
mkdirSync(`${OUT}/vocabulary`, { recursive: true });
copyFileSync(`${ROOT}scripts/create-discovery/vocabulary/normalise.mjs`, `${OUT}/vocabulary/normalise.mjs`);
copyFileSync(`${ROOT}scripts/create-discovery/vocabulary/business-purpose.json`, `${OUT}/vocabulary/business-purpose.json`);
copyFileSync(`${HERE}harness.css`, `${OUT}/harness.css`);
copyFileSync(`${HERE}app.mjs`, `${OUT}/app.mjs`);
copyFileSync(`${HERE}index.html`, `${OUT}/index.html`);

console.log(`harness written to ${OUT}`);
console.log(`serve it:  node -e "..." or any static server, then open index.html`);
