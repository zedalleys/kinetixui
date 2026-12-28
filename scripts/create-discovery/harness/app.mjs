/**
 * app.mjs — the harness's view layer. It owns no search logic: every result, count, explanation and
 * recovery suggestion below comes from `engine.mjs`, the same module `node --test` runs.
 *
 * Two behaviours are deliberate and are what the browser gate checks:
 *
 *   A chip's number is the engine's facet count, which is computed with the other filters applied. So the
 *   number beside a chip is the number of results clicking it gives — not a corpus total that reads as
 *   coverage the current view does not have.
 *
 *   A platform a result does not carry is rendered as an explicit absence, not omitted. An omitted platform
 *   is indistinguishable from one the reader did not look for.
 */
import { search, indexCorpus, explain, FACETS } from "./engine.mjs";
import { withPurpose } from "./vocabulary/normalise.mjs";

const corpus = withPurpose(
  await fetch("./corpus.json").then((r) => r.json()),
  await fetch("./vocabulary/business-purpose.json").then((r) => r.json()),
);
const index = indexCorpus(corpus);

/** Facet order on the page: business purpose first, because that is what a Create Studio user starts from. */
const SHOWN = [
  ["industry", "Industry"],
  ["businessFunction", "Business function"],
  ["workflow", "Workflow"],
  ["availability", "Availability"],
  ["kind", "Kind"],
  ["platform", "Platform"],
  ["platformFamily", "Platform family"],
  ["componentCategory", "Component category"],
  ["blockCategory", "Block category"],
  ["accessibilityEvidenceOn", "Has accessibility evidence on"],
  ["publishedOn", "Published on"],
];

const el = (id) => document.getElementById(id);
const state = { q: "", facets: Object.fromEntries(SHOWN.map(([n]) => [n, []])) };

const text = (tag, cls, s) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (s !== undefined) n.textContent = s;
  return n;
};

/* ------------------------------------------------------------------------------------------------- facets */

function renderFacets(counts) {
  const host = el("facets");
  host.replaceChildren();
  for (const [name, label] of SHOWN) {
    const fs = text("fieldset", "facet");
    fs.dataset.facet = name;
    fs.append(text("legend", null, label));
    const opts = text("div", "facet-options");
    for (const option of counts[name]) {
      const wrap = text("div", "facet-option");
      wrap.dataset.empty = String(option.count === 0);
      const id = `f-${name}-${String(option.id).replace(/[^a-z0-9]+/gi, "-")}`;
      const box = document.createElement("input");
      box.type = "checkbox";
      // Deliberately NOT `.kx-checkbox`: that class paints @kinetixui/angular's own checkbox, which is a
      // button with `aria-checked` and a glyph child. Putting it on a native input would render something
      // that looks like the component and behaves like neither. The harness paints this control itself, from
      // the same tokens, and `harness.css` says so.
      box.className = "chip-box";
      box.id = id;
      box.checked = state.facets[name].includes(option.id);
      // A chip whose count is 0 and which is not already chosen would only lead to an empty view.
      box.disabled = option.count === 0 && !box.checked;
      box.addEventListener("change", () => {
        state.facets[name] = box.checked ? [...state.facets[name], option.id] : state.facets[name].filter((v) => v !== option.id);
        run({ keepFocus: id });
      });
      const lab = document.createElement("label");
      lab.className = "kx-label";
      lab.htmlFor = id;
      lab.append(text("span", null, option.label ?? option.id), text("span", "kx-badge kx-badge--outline", String(option.count)));
      wrap.append(box, lab);
      opts.append(wrap);
    }
    fs.append(opts);
    host.append(fs);
  }
}

/* ------------------------------------------------------------------------------------------------ results */

const LEVEL_WORD = {
  runtime: "verified in a real browser",
  headless: "verified headless",
  build: "builds",
  source: "source only",
  "not-implemented": "not implemented",
};

function platformLine(result) {
  const ul = text("ul", "platforms");
  ul.setAttribute("aria-label", "Platform support");
  for (const p of corpus.vocab.platform) {
    const declared = result.platforms.includes(p.id);
    const ev = result.evidence?.[p.id];
    const li = text("li", declared ? "" : "absent");
    const level = declared ? (ev?.level ?? "not-implemented") : "not-implemented";
    li.textContent = declared ? `${p.label}: ${LEVEL_WORD[level]}` : `${p.label}: not available`;
    ul.append(li);
  }
  return ul;
}

function renderResults(res) {
  el("result-count").textContent =
    res.total === 0 ? "No results" : `${res.total} result${res.total === 1 ? "" : "s"}`;

  const diag = el("diagnostics");
  diag.replaceChildren();
  for (const d of res.diagnostics) {
    const a = text("div", "kx-alert kx-alert--warning");
    a.setAttribute("role", "status");
    const title =
      d.code === "facet-unavailable" ? `“${d.facet}” is not a filter this catalogue can offer`
      : d.code === "unknown-facet" ? `“${d.facet}” is not a filter`
      : d.code === "unknown-evidence-level" ? `“${d.value}” is not an evidence level`
      : `Nothing is registered as “${d.value}” under ${d.facet}`;
    a.append(text("span", "kx-alert-title", title));
    a.append(text("span", "kx-alert-description", d.reason ?? "The filter stands and matches nothing, so this view is not quietly wider than you asked for."));
    diag.append(a);
  }

  const rec = el("recovery");
  rec.replaceChildren();
  if (res.total === 0) {
    const card = text("section", "kx-card");
    const head = text("div", "kx-card-header");
    head.append(text("h3", "kx-card-title", "Nothing matches all of that"));
    head.append(text("p", "kx-card-description", res.relaxations.length ? "Each button below drops one constraint and says what it recovers." : "No single change recovers results. Clear all filters to start again."));
    const body = text("div", "kx-card-content");
    const list = text("ul", "recovery-list");
    for (const r of res.relaxations) {
      const li = document.createElement("li");
      const b = text("button", "kx-btn kx-btn--outline kx-btn--sm", `Drop ${r.drop} → ${r.would} result${r.would === 1 ? "" : "s"}`);
      b.type = "button";
      b.addEventListener("click", () => {
        if (r.drop === "q") { state.q = ""; el("q").value = ""; } else state.facets[r.drop] = [];
        run({ keepFocus: "results" });
      });
      li.append(b);
      list.append(li);
    }
    body.append(list);
    card.append(head, body);
    rec.append(card);
  }

  const host = el("result-list");
  host.replaceChildren();
  for (const r of res.results) {
    const li = text("li", "result kx-card");
    const head = text("div", "kx-card-header");
    const row = text("div", "result-title-row");
    row.append(text("h3", "kx-card-title", r.title));
    row.append(text("span", "kx-badge kx-badge--secondary", r.kind));
    row.append(
      text(
        "span",
        r.availability === "implemented" ? "kx-badge kx-badge--success" : "kx-badge kx-badge--warning",
        // A module export is implemented and shipped, and is NOT a catalogue entry — saying "in the
        // catalogue" over an @kinetixui/iot export would be the count inflation the separate kind
        // exists to avoid, printed on the one surface a reader actually looks at.
        r.availability !== "implemented"
          ? `proposed · ${r.roadmap?.status ?? "planned"}`
          : r.kind === "module-export"
            ? "in @kinetixui/iot"
            : "in the catalogue",
      ),
    );
    if (r.lifecycle === "beta") row.append(text("span", "kx-badge kx-badge--outline", "beta"));
    if (r.availability === "implemented" && !r.installable) row.append(text("span", "kx-badge kx-badge--warning", "no export"));
    head.append(row);
    if (r.slug) head.append(text("p", "kx-card-description", r.slug));
    const body = text("div", "kx-card-content");
    // With no query and no filter there is nothing to explain, and a bare "Matched because:" with an empty
    // tail reads as a value that failed to load. The line appears only when it carries a reason.
    const why = explain(r, corpus);
    if (why) body.append(text("p", "why", `Matched because: ${why}`));
    // The reader's own words this result did NOT match. Without this line, a half-matched result reads
    // as a full match and the reader cannot tell how loose the search was being on their behalf.
    if (r.unmatchedTokens?.length) {
      body.append(text("p", "unmatched", `Did not match: ${r.unmatchedTokens.join(", ")}`));
    }
    body.append(platformLine(r));
    if (r.availability === "implemented" && !r.installable) {
      body.append(text("p", "note", `Nothing to import: ${r.platformNote ?? "a documented composition with no export of its own."}`));
    } else if (r.availability === "implemented" && !r.inCliRegistry) {
      body.append(text("p", "note", "Not offered by `npx @kinetixui/cli add`; copy it from the documentation instead."));
    }
    if (r.availability === "proposed") {
      body.append(text("p", "note", "A roadmap proposal. Nothing is implemented, built, published or verified for it on any platform."));
    }
    li.append(head, body);
    host.append(li);
  }
}

/* ---------------------------------------------------------------------------------------------------- run */

function run({ keepFocus } = {}) {
  const active = Object.values(state.facets).reduce((n, v) => n + v.length, 0);
  el("active-count").textContent = active === 0 ? "No filters" : `${active} filter${active === 1 ? "" : "s"} active`;
  // `purpose` mode, because this field is where a product team types a sentence about what they are
  // building. Strict mode would return nothing for almost all of those: 24 of 24 English purpose
  // queries came back empty at the M5.52 baseline. The looseness is paid for by every result naming
  // the words it did not match, rendered below.
  const res = search(corpus, { q: state.q, facets: state.facets, mode: "purpose" }, index);
  renderFacets(res.facetCounts);
  renderResults(res);
  if (keepFocus && keepFocus !== "results") document.getElementById(keepFocus)?.focus();
  if (keepFocus === "results") el("results").focus();
  document.body.dataset.total = String(res.total);
}

el("q").addEventListener("input", (e) => {
  state.q = e.target.value;
  run();
});
el("clear-all").addEventListener("click", () => {
  state.q = "";
  el("q").value = "";
  for (const [n] of SHOWN) state.facets[n] = [];
  run({ keepFocus: "clear-all" });
});

const list = el("unavailable-list");
for (const [name, reason] of Object.entries(corpus.unavailableFacets)) {
  list.append(text("dt", null, name), text("dd", null, reason));
}

el("toggle-theme").addEventListener("click", (e) => {
  const on = document.documentElement.classList.toggle("dark");
  e.target.setAttribute("aria-pressed", String(on));
  e.target.textContent = on ? "Light" : "Dark";
});
el("toggle-dir").addEventListener("click", (e) => {
  const rtl = document.documentElement.dir !== "rtl";
  document.documentElement.dir = rtl ? "rtl" : "ltr";
  e.target.setAttribute("aria-pressed", String(rtl));
  e.target.textContent = rtl ? "LTR" : "RTL";
});

run();
document.body.dataset.ready = "true";
