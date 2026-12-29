import { IntentLink as Link } from "@/components/intent-link";
import { BrandMark } from "./brand-mark";
import { BioluminescentCanvas } from "./bioluminescent-canvas";
import { siteConfig } from "@/lib/site";
import { ctaAttrs } from "@/lib/analytics-surfaces";

/**
 * `cta` marks a link whose click is a product CTA. Only the path to installation carries one: the footer is on
 * every route, so tagging each link here would attribute ordinary navigation as intent. Plain data attributes,
 * read by the provider's delegated listener, so this file stays a server component.
 */
const COLS: { title: string; links: { label: string; href: string; cta?: ReturnType<typeof ctaAttrs> }[] }[] = [
  {
    title: "Docs",
    links: [
      { label: "Introduction", href: "/docs" },
      { label: "Installation", href: "/docs/installation", cta: ctaAttrs("footer", "installation", "footer") },
      { label: "Theming", href: "/docs/theming" },
      { label: "Accessibility", href: "/docs/accessibility" },
    ],
  },
  {
    title: "Explore",
    links: [
      { label: "Components", href: "/components" },
      { label: "Blocks", href: "/blocks" },
      { label: "Use cases", href: "/capabilities" },
      { label: "Charts", href: "/charts" },
      { label: "Create", href: "/create" },
    ],
  },
  {
    title: "Project",
    links: [
      { label: "Changelog", href: "/docs/changelog" },
      { label: "Source", href: siteConfig.repo },
      { label: "Design source", href: siteConfig.figma },
    ],
  },
];

/*
  The footer is the page's closing water.

  Until 2026-12-22 it was a print surface: the `accent` panel as paper, with a two-plate Arabian landscape
  engraving (one per theme) printed on it. The owner approved the bioluminescent direction that day, and a
  desert horizon under a jellyfish hero is two worlds on one page, so the engraving is withdrawn and the
  footer closes in the same lit water the hero opens in. Nothing was deleted: the plates and their comments
  are in git at 7087e991 and the `.webp` files remain under `public/footer/`, so this is one import and one
  element to put back. `design-assets/bioluminescent/REFERENCE.md` records the decision.

  What did not change: the panel is still the `accent` token, the paper grain still textures it, the mark
  still matches the header (`primary`), headings are `foreground` and secondary text is `foreground` at 70%
  — 18.2:1 and 7.3:1 on light `accent`, 14.7:1 and 7.8:1 on dark. `muted-foreground` is 4.8:1 on light
  `accent`, so it is still not used. The current field is drawn under all of it at a maximum stratum alpha
  of 0.15 over a wash that peaks at 0.36 × `--kx-bio-ink`, which is why those ratios survive it; the
  rendered contrast is held by `check:a11y-site`, not by this note.
*/
const focusRing =
  "rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-accent";

export function SiteFooter() {
  return (
    // `isolate` is load-bearing: the current field sits at z-index -1 so the content reads over it, and
    // without a stacking context here that -1 would put it behind the footer's own `bg-accent` panel,
    // where it would never be seen.
    <footer className="relative isolate overflow-hidden bg-accent text-foreground">
      {/* Paper grain: a seamless 384px tile under everything, so the plain panel and the plate read as one sheet.
          `overlay` against mid-grey is neutral on average, so it textures the parchment without dulling it. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.22] mix-blend-overlay"
        style={{ backgroundImage: "url(/footer/paper-grain.webp)", backgroundSize: "384px" }}
      />

      {/* The current field: the hero's water, an order of magnitude calmer.
          Behind the content, masked to fade in from the top so the band above
          the footer is not ended by a line where the canvas begins. */}
      {/*
        The current field. A still scene: it is drawn on mount, on resize and on
        a theme change, and never requests an animation frame. That is why the
        footer needs no pause of its own — there is no motion here to stop, on
        this route or any other.
      */}
      <BioluminescentCanvas scene="currents" className="kx-bio-currents" />

      <div className="relative z-10 mx-auto max-w-screen-2xl px-4 sm:px-6 lg:px-8">
        {/*
          Four columns from `lg`, not `md`, and `minmax(0,1fr)` rather than `1fr`.

          A bare `1fr` track has `min-width: auto`, so it cannot shrink below its own min-content. At 768 — which
          is exactly where `md` turned this into four columns — the three link columns got about 133px each while a
          single word like "Changelog" needs 144px at the reader's doubled text size, so the footer pushed every
          page sideways by 176px. `minmax(0,1fr)` lets a track yield; moving the breakpoint to `lg` gives the
          columns room to exist at all before they are asked to. Below `lg` the footer stacks, which reflows.
        */}
        <div className="grid gap-10 pb-12 pt-16 lg:grid-cols-[2fr_repeat(3,minmax(0,1fr))] lg:pt-20">
          <div>
            <div className="flex items-center gap-2.5">
              <BrandMark className="size-8 shrink-0" />
              <span className="font-display text-wordmark font-bold tracking-[-0.035em]">
                Kinetix<span className="text-brand">UI</span>
              </span>
            </div>
            {/* The canonical tagline, not a second copy of it: this paragraph carried the retired
                "One token architecture, in motion across every platform" long after the hero dropped it. */}
            <p className="mt-5 max-w-sm text-base leading-relaxed text-foreground/70">
              {siteConfig.tagline} This site is built with it.
            </p>
          </div>

          {COLS.map((col) => (
            <div key={col.title}>
              <p className="mb-4 text-sm font-semibold">{col.title}</p>
              <ul className="grid gap-3 text-sm">
                {col.links.map((l) => {
                  const external = l.href.startsWith("http");
                  return (
                    <li key={l.label}>
                      <Link
                        href={l.href}
                        {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
                        {...(l.cta ?? {})}
                        className={`text-foreground/70 transition-colors hover:text-foreground ${focusRing}`}
                      >
                        {l.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2 border-t border-border py-6 text-body-sm text-foreground/70 sm:flex-row sm:items-center sm:justify-between">
          {/* The licence line and the creator credit are one group, so the bar keeps its two-sided balance.
              A third top-level item would be centred by `justify-between`, which is more prominence than a
              by-line should take next to the product's own copyright. */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
            <p>© 2026 KinetixUI — beta</p>
            {/* Underlined rather than colour-only: this is a link inside a text block, which is exactly the
                shape that tripped `link-in-text-block` on the homepage. It inherits the bar's muted tone, so
                it reads as a credit and not as a call to action. */}
            <p>
              Created by{" "}
              <Link
                href="https://zedalleys.com/"
                target="_blank"
                rel="noreferrer"
                className={`underline underline-offset-4 transition-colors hover:text-foreground ${focusRing}`}
              >
                Zed Alleys
              </Link>
            </p>
          </div>
          <p className="font-mono">tokens · DTCG → Style Dictionary</p>
        </div>
      </div>

    </footer>
  );
}
