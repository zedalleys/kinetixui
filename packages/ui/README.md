# @kinetixui/ui

The React implementation of KinetixUI — CVA + Radix + Tailwind components styled only against the
KinetixUI semantic token layer, never a raw hex.

**Beta.** The catalogue is settled enough to build on (97 of 109 entries are lifecycle `stable`; the rest are `beta`), but the
package is pre-1.0 and minor versions can still move an API.

```bash
npm install @kinetixui/ui
```

`@kinetixui/tokens` comes with it as a real dependency, so the token contract is always present and in
step. React 18 or 19 is a peer you supply.

## Two ways to install, and they are genuinely different

| | npm package | Registry (copy the source) |
| --- | --- | --- |
| Command | `npm install @kinetixui/ui` | `npx @kinetixui/cli add button` |
| You get | A versioned dependency | The component's source, in your repo |
| Updates | `npm update` | You own it; re-run `add` to take a newer version |
| Editing | Wrap or restyle from outside | Edit the file |
| Cost | The whole library resolves (see **Bundle size** below) | Only the components you asked for |

Both compile against the same tokens. Most teams want the registry for components and npm for tokens.

## Minimal usage

Three things have to be true: the token stylesheet is loaded, the Tailwind preset is applied, and
`.dark` is on an ancestor when you want the dark set.

```css
/* your global stylesheet: all four, in this order */
@import "@kinetixui/tokens/css";
@import "@kinetixui/tokens/css/dark";
@import "@kinetixui/tokens/css/extras";
@import "@kinetixui/tokens/css/extras/dark";
```

```ts
// tailwind.config.ts
import preset from "@kinetixui/ui/tailwind.config";

export default {
  presets: [preset],
  content: ["./src/**/*.{ts,tsx}", "./node_modules/@kinetixui/ui/dist/**/*.js"],
};
```

```tsx
import { Button, Card, CardContent, Dialog, DialogContent, DialogTrigger } from "@kinetixui/ui";

export function Example() {
  return (
    <Card>
      <CardContent>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="Primary">Open</Button>
          </DialogTrigger>
          <DialogContent>Anything.</DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}
```

## Entry points

| import | contains |
| --- | --- |
| `@kinetixui/ui` | every component and its prop types |
| `@kinetixui/ui/tailwind.config` | the Tailwind preset — token scales, the `.dark` variant, the animation utilities |

There is no per-component subpath, and none is needed: import from `@kinetixui/ui` and see the note below.

## Bundle size

`dist/` keeps one file per component, so a bundler drops the ones you do not import. Measured in a Next.js 15
production build (gzipped JavaScript on top of an empty page), a page with one `Button` adds about 11 kB and one
with a `Chart` about 119 kB, most of which is Recharts. `pnpm check:ui-consumer-size` in the repository measures
this from the packed package on every pull request.

**Next.js App Router:** a server component that imports from `@kinetixui/ui` loads every component that *any*
server component in the app imports, because the package entry is one client boundary. To load only what each page
uses, add:

```js
// next.config.mjs
export default { experimental: { optimizePackageImports: ["@kinetixui/ui"] } };
```

**Tailwind:** scan `./node_modules/@kinetixui/ui/dist/**/*.js`. A `content` entry that names only `dist/index.js`
also works: the build lists every class name there in comments, and CI checks that both entries generate the same CSS.

If you want the source in your project instead, use the registry (`npx @kinetixui/cli add button`).

## Environment

- **React** 18 or 19 (`react` and `react-dom` are peers)
- **Tailwind CSS** 3.4, via the exported preset
- ESM only — the package is `"type": "module"` and ships no CommonJS build
- TypeScript types are shipped (`dist/index.d.ts`)

## Accessibility

Interactive components are built on Radix primitives, so keyboard behaviour and ARIA wiring come from a
maintained implementation rather than a hand-rolled one. Focus is always visible via the `--ring` token
and `focus-visible`.

What is actually verified, per component, is published rather than asserted: every component in this
package passes axe with **all rules enabled, in light and dark**, with an empty baseline — a new
violation fails CI, and so does a baselined one that stops occurring. Contrast is a separate gate: every
semantic token pair is audited against WCAG AA in both themes. The per-component, per-kind evidence
table is at [kinetixui.com/docs/platforms](https://kinetixui.com/docs/platforms).

RTL is in progress. Components are being converted from physical to logical Tailwind utilities and the
conversion is enforced forward in CI, but it is not complete — see
[RTL](https://kinetixui.com/docs/rtl) for where it stands.

## Limitations worth knowing before you adopt

- Pre-1.0: minor versions can move an API.
- In a Next.js App Router app, per-page loading needs one config line (above).
- One catalogue entry, `combobox`, is a documented **recipe** over `Command` rather than a component —
  there is no `Combobox` export. The catalogue is 109 entries, 108 of which are components.
- No visual-regression suite exists yet, on any platform.

## Links

- Documentation — <https://kinetixui.com/docs>
- Components — <https://kinetixui.com/components>
- Installation — <https://kinetixui.com/docs/installation>
- Per-platform coverage and evidence — <https://kinetixui.com/docs/platforms>
- Source — <https://github.com/zedalleys/kinetixui>

## License

MIT
