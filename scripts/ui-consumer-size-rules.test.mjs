import assert from "node:assert/strict";
import test from "node:test";
import { budgetProblems, pageFiles, sizeProblems } from "./ui-consumer-size-rules.mjs";

const pages = { single: ["none", "button"], shared: ["none", "button", "chart"], optimized: ["none", "button", "chart"] };
const budgets = () => ({ single: { button: 10 }, shared: { button: 10, chart: 20 }, optimized: { button: 10, chart: 20 } });

test("a complete budget file is accepted", () => assert.deepEqual(budgetProblems(budgets(), pages), []));

for (const bad of ["invalid-budget", "10", null, NaN, Infinity, 0, -1, 1.5]) {
  test(`the limit ${String(bad)} (${typeof bad}) is rejected`, () => {
    const file = budgets();
    file.shared.chart = bad;
    assert.equal(budgetProblems(file, pages).length, 1);
  });
}

test("a missing limit, a missing build, an unknown page and an unknown build are rejected", () => {
  const missing = budgets();
  delete missing.shared.chart;
  assert.match(budgetProblems(missing, pages)[0], /shared\/chart has no budget/);
  assert.equal(budgetProblems(undefined, pages).length, 5);
  assert.match(budgetProblems({ ...budgets(), single: { button: 10, old: 5 } }, pages)[0], /single\/old has a budget but no page/);
  assert.match(budgetProblems({ ...budgets(), extra: {} }, pages)[0], /extra has budgets but is not a build/);
});

test("a page's files are read once each, JavaScript only", () => {
  const own = "static/chunks/app/button/page-1.js";
  assert.deepEqual(pageFiles({ pages: { "/button/page": ["a.js", "a.js", "b.css", own] } }, "button"), ["a.js", own]);
});

test("a missing, empty or incomplete file list is rejected", () => {
  for (const manifest of [{}, { pages: {} }, { pages: { "/button/page": [] } }, { pages: { "/button/page": ["b.css"] } }, { pages: { "/button/page": ["shared.js"] } }]) {
    assert.throws(() => pageFiles(manifest, "button"), /lists no JavaScript of its own/);
  }
});

test("sizes are compared with their limits, inclusive", () => {
  const routes = (added) => ({ none: { gzip: 100, added: 0 }, button: { gzip: 100 + added, added } });
  assert.deepEqual(sizeProblems("single", routes(10), { button: 10 }), []);
  assert.match(sizeProblems("single", routes(11), { button: 10 })[0], /over its limit/);
  assert.match(sizeProblems("single", routes(0), { button: 10 })[0], /not valid/);
  assert.match(sizeProblems("single", routes(5), {})[0], /over its limit/);
  assert.match(sizeProblems("single", { button: { gzip: 5, added: 5 } }, { button: 10 })[0], /no measured size/);
});
