# Dependency graphs for ui-consumer-size

The limits in `packages/ui/size-budgets.json` describe the versions this workspace has locked. A new install takes the
newest versions our ranges allow, and those can be larger. These two locked npm graphs let the same tool measure both.

| Folder | Versions |
|---|---|
| `pinned` | the ones in `pnpm-lock.yaml`, installed by npm |
| `fresh-2026-12-29` | the newest in range on that day, with React 19.3.1 and Next.js 15.5.29 |

```bash
cp -R scripts/fixtures/ui-size-graphs/fresh-2026-12-29 /tmp/graph
(cd /tmp/graph && npm ci --ignore-scripts)
node scripts/ui-consumer-size.mjs --check --graph /tmp/graph
```

Install outside the repository, and keep the folder: the same graph at another path moved the chart page by up to
2.3 kB and the others by about 0.1 kB, because the path changes the order of the modules. Compare a library change on one graph only, never one graph against the other.
Measured with Node 22.23.3 and npm 10.9.9. CI does not run these graphs, and a change to `pnpm-lock.yaml` makes
`pinned` out of date.
