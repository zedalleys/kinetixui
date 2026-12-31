---
"@kinetixui/ui": patch
---

A new Next.js 15 app can build with `@kinetixui/ui` again.

`react-resizable-panels` 4.16.0 started importing `Activity` from React. React added it in 19.2, and the copy of React that Next.js 15 builds App Router code with does not export it. `@kinetixui/ui` accepted any 4.x from 4.14.4, so a fresh install picked up a version that could not build there. The range is now `>=4.14.4 <4.16.0`.

**No API change.** A project that already has 4.16.0 or later in its lockfile will move back to a 4.15 release on its next install. The cap is temporary and will be lifted with the grouped dependency update.
