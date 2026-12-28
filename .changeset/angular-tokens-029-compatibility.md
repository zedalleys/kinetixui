---
"@kinetixui/angular": patch
---

Angular: `@kinetixui/tokens` 0.29.0 is accepted, as a reviewed compatibility assertion rather than
an automatic range rewrite.

The peer range widens from `>=0.24.0 <0.29.0` to `>=0.24.0 <0.30.0`. The **floor stays at 0.24.0**:
nothing here drops support for a tokens version this package already published as supporting. Left
to itself, `changeset version` would have rewritten the range to `>=0.29.0 <0.30.0` on the first
tokens minor that crossed the old ceiling, raising the floor by five minors; the peer-floor audit
rejects that, and this changeset is what it is asking for.

What the assertion rests on, and what it does not cover, is recorded in
`packages/ui-angular/COMPATIBILITY.md`. In short: a strict offline consumer install of the actual
packed Angular package against actual tokens 0.29.0, with AOT compilation and a production
partial-linker build, twelve theme × direction × text-scale arms against the package's existing
large-text contract, and paired axe scans. It does not certify every component, every Angular or
framework version, physical screen readers, or future 0.29.x behaviour. Angular remains **Preview**;
accepting a newer tokens is not a graduation.
