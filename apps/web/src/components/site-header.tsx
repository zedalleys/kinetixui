"use client";

import { IntentLink as Link } from "@/components/intent-link";
import { usePathname } from "next/navigation";
import { BrandMark } from "./brand-mark";
import { cn } from "@/lib/utils";
import { mainNav, siteLinks } from "@/lib/site-links";
import { CommandMenu } from "./command-menu";
import { GitHubButton } from "./github-button";
import { ModeToggle } from "./mode-toggle";
import { MobileNav } from "./mobile-nav";

export function SiteHeader() {
  const pathname = usePathname();

  return (
    // 95%, not a lighter wash: the page scrolls under this bar, and at 70% the marks passing beneath took
    // the menu labels from 5.10:1 to 3.44:1. At 95% even solid black underneath leaves them above 4.5:1.
    <header className="sticky top-0 z-40 w-full bg-background/95 backdrop-blur">
      {/* row 1 — identity + tools */}
      {/*
        `min-h-12` and `flex-wrap`, not `h-12`: everything in this row is sized in `rem` — the mark is `size-8`
        and each tool button `size-9` — so at the reader's doubled text size the row needs about 370px of a
        320px viewport and pushed every page on the site sideways. The controls growing is correct (a 36px
        target becoming 72px is the point of the setting); the row not being allowed to grow was the bug.
        A fixed height would clip them instead, which is worse.
      */}
      <div className="mx-auto flex min-h-12 max-w-screen-2xl flex-wrap items-center gap-3 px-4 sm:gap-4 sm:px-6 lg:px-8">
        {/*
          The focus ring is the same one the three tools to the right of it already draw
          (`github-button.tsx`, and `mobile-nav.tsx` on the small-screen menu): `--ring`, 2px, with
          the UA outline turned off. Before this, the wordmark and the eight nav links below set no
          ring of their own, so Chromium drew its `outline: auto 1px` instead — visible, and
          adequately contrasting in both themes, which is why no axe rule ever objected, but it is
          the only keyboard affordance on the site that does not come from the token. It therefore
          ignores a custom theme's `--ring`, and it differs between browsers.

          `rounded-sm` only so the ring has a shape; the link's own geometry is unchanged.
        */}
        <Link
          href="/"
          className="group flex items-center gap-2.5 rounded-sm kx-header-focus focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <BrandMark className="size-8 shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5" />
          <span className="font-display text-wordmark font-bold tracking-[-0.035em]">
            Kinetix<span className="text-brand">UI</span>
          </span>
        </Link>

        <span data-site-version className="hidden font-mono text-body-sm text-muted-foreground sm:inline">
          v{siteLinks.version} — beta
        </span>

        {/*
          The tools are one flex child of the row, so `flex-wrap` on the row lets the GROUP move to a second line
          but does nothing for the group's own contents. At 640 — where `sm` has just made the command menu
          visible — the group's min-content width exceeded the row on its own and the page still overflowed by
          106px. It needs to wrap internally too, and `justify-end` keeps it against the inline end whether it
          sits beside the mark or under it.
        */}
        <div className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
          <CommandMenu />
          <GitHubButton />
          <ModeToggle />
          <MobileNav />
        </div>
      </div>

      {/* row 2 — numbered section index (desktop) */}
      {/*
        `flex-wrap` and `min-h-10`, for the same reason and with the same shape of cause.

        The comment below records tightening the gutter at `md` to buy 64px across the bar. That fix was real but
        it was a width *budget*, and a budget only balances at one text size: the label is `text-sm`, which this
        preset emits in `rem`, so at 200% text the eight items need 1608px and overflowed a 1280px viewport by
        328px — identically on all 21 pages, because this header is shared. Wrapping removes the budget instead
        of re-tuning it, so there is no text size at which the arithmetic stops working.

        Wrapping rather than `overflow-x-auto`: every destination stays visible and reachable without a second
        scroll axis, which is what WCAG 1.4.10 is asking for. The active underline is positioned per item, so it
        follows an item onto the second line without any change.
      */}
      <nav
        aria-label="Primary"
        className="mx-auto hidden min-h-10 max-w-screen-2xl flex-wrap items-stretch border-t border-border px-4 text-sm sm:px-6 md:flex lg:px-8"
      >
        {mainNav.map((item, i) => {
          const active =
            item.href === "/docs" ? pathname.startsWith("/docs") : pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              // "page" only on the page itself; "Docs" is marked as the current section on every /docs/* page.
              aria-current={pathname === item.href ? "page" : active ? "true" : undefined}
              className={cn(
                // px-2 at md, not px-3: the bar shows every primary nav item from 768px up, and at exactly that
                // width eight items at px-3 overflowed the viewport by 12px — which showed up as sideways scroll
                // on every page, since this header is shared. Tightening the gutter one step at md buys 64px
                // across the bar and leaves the roomier lg spacing untouched.
                "group relative flex items-center gap-2 px-2 font-medium transition-colors lg:px-4",
                // The same `--ring` the tools in row 1 draw, but INSET. These items are
                // `items-stretch`, so they are the full height of the bar and sit flush against the
                // `border-t` above and the kinetic hairline below; a ring drawn outside the box
                // overlaps both and reads as a misalignment rather than a focus indicator. Inset
                // keeps the whole ring inside the item, where there is room for it.
                "kx-header-focus focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="font-mono text-body-sm text-muted-foreground transition-colors group-hover:text-primary">
                {String(i + 1).padStart(2, "0")}
              </span>
              {item.title}
              {item.soon && (
                <span className="rounded-[3px] border border-border px-1 font-mono text-label-md uppercase tracking-wider text-muted-foreground">
                  soon
                </span>
              )}
              <span
                className={cn(
                  "absolute inset-x-3 -bottom-px h-0.5 bg-primary transition-transform duration-300 lg:inset-x-4",
                  active ? "scale-x-100" : "scale-x-0",
                )}
              />
            </Link>
          );
        })}
      </nav>

      {/* kinetic hairline */}
      <div className="h-px w-full bg-gradient-to-r from-transparent via-primary/60 to-transparent" />
    </header>
  );
}
