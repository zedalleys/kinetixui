# `@kinetixui/angular` — tokens compatibility

The `@kinetixui/tokens` peer range in `package.json` is a **claim**: bring a tokens in this range
and this package works. This file records what each widening of that claim was measured against.

`changeset version` rewrites a peer range automatically when a release takes the depended-on
package past its ceiling, and the rewrite it produces raises the floor as well — so an automatic
widening drops support this package already published as having. `peerFloor` in
`release/publish-packages.json` names the oldest tokens still supported (currently **0.24.0**) and
the release preflight rejects any range that stops accepting it. That rejection is the point at
which a human states, here, what the new ceiling rests on.

## `>=0.24.0 <0.30.0` — accepting tokens 0.29.0

Measured against an experimental tarball that changes **only** version and peer metadata; every
code, style and typing file matches the actual packed 0.26.3, with the comparison recorded by hash
(`16385389…`). It is a verification artifact and was never published.

**Installed and built.** Fresh strict offline consumers select the actual packed Angular package and
actual tokens 0.29.0 — Angular 21.2.25, RxJS 7.8.2, TypeScript 5.9.3 — with no `--legacy-peer-deps`
and no `--force`. AOT `ngc` compilation succeeds, and so does a production consumer build through
the partial linker and esbuild; the build metafiles show resolution through the packed public API,
not through source aliases.

**Behaviour and accessibility.** Twelve arms — light/dark × LTR/RTL × normal/200% text/reduced
motion — against the package's **existing** large-text contract, which tolerates a 0.08 normalized
difference. Eight paired arms compare published tokens 0.28 against experimental 0.29 directly:
both show 40px actual CSS travel at a 32px root, normalizing to 0.95238, and both satisfy the
existing contract identically. Normal-motion intermediate travel, reduced-motion static end state,
restored motion, disabled semantics, switch focus painting, SegmentedControl native arrow keys and
no overflow all pass. Eight paired scoped axe scans find 0 violations; representative contrast
15.836:1 light, 13.623:1 dark. Four further packed arms cover checkbox Space, native radio
arrows and disabled wrapping, nested inherited/LTR/RTL switch geometry, and rapid interaction.

**Instruments proved able to fail.** Removing a normal transition, mutating an action token,
escaping an RTL transform from its track, and forcing 1:1 text contrast were each detected and then
restored.

### What this does not establish

- **No threshold was lowered.** An extra, stricter 0.02 endpoint assumption was applied to scaled
  text during the first pass and fails on **both** the published 0.28 baseline and the experimental
  0.29 build, identically. It is the normal-text travel assertion applied where the large-text
  contract governs. It is retained as a diagnostic, not resolved, and not counted as a 0.29
  regression.
- An optional Home/End diagnostic fails 8 checks because this native-radio contract does not
  implement that extension. Unsupported behaviour, not a new regression.
- A middle-frame counter has a known scaled stationary-endpoint limitation and is not used as motion
  proof.
- Not certified: every component, every Angular or framework version, physical screen readers,
  every motion family, and future 0.29.x behaviour.
- Angular remains **Preview**. Accepting a newer tokens is not graduation; the graduation contract
  is a separate thing.
