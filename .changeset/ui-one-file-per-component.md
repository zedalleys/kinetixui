---
"@kinetixui/ui": minor
---

`@kinetixui/ui` ships one file per component, so an app loads only the components it imports.

In a Next.js 15 production build, a page with one `Button` now adds about 11 kB of gzipped JavaScript. It added
about 299 kB before, because the package was a single file. Imports, exports and types are unchanged.

- Your Tailwind `content` keeps working, whether it names `node_modules/@kinetixui/ui/dist/**/*.js` (the pattern the
  README gives) or only `dist/index.js`. The class names are now in the component files, so `dist/index.js` lists them in
  comments.
- In the Next.js App Router, add `experimental.optimizePackageImports: ["@kinetixui/ui"]` for each page to load only
  its own components. Without it, server components share one set for the whole app.
- The stylesheets that Drawer and Toast add at runtime are now added only when the app uses those components.
