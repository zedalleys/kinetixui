"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { Button } from "@kinetixui/ui";
import { Menu } from "lucide-react";
import { useDeferredModule } from "./use-deferred-module";

// Where it shows depends on the page. Everywhere else the primary nav bar takes over at `md`. On /docs/* the docs
// sidebar only appears at `lg-rem`, so hiding this at `md` left 768–1023px with no way to reach another docs page but
// the pager and in-page links. On docs pages it stays until the sidebar takes over.
//
// `lg-rem`, not `lg`: the sidebar's own breakpoint. The two have to be the same question asked once, or a reader
// between them gets both or neither. At 1280px with a 32px default font size `lg` is true and `lg-rem` is not, so
// a `lg:hidden` trigger beside a `lg-rem:block` sidebar would leave that reader with no docs navigation at all.
export function menuBreakpointClass(pathname: string): string {
  return pathname === "/docs" || pathname.startsWith("/docs/") ? "lg-rem:hidden" : "md:hidden";
}

export function MobileNav() {
  const [open, setOpen] = React.useState(false);
  const pathname = usePathname();
  const button = React.useRef<HTMLButtonElement>(null);
  const [sheet, preload] = useDeferredModule(
    () => import(/* webpackPrefetch: true */ "./mobile-nav-sheet"),
    () => setOpen(false),
  );

  return (
    <div className={menuBreakpointClass(pathname)}>
      <Button
        ref={button}
        variant="Ghost"
        size="icon"
        aria-label="Menu"
        className="kx-hit"
        aria-haspopup="dialog"
        aria-expanded={open}
        data-state={open ? "open" : "closed"}
        onPointerEnter={preload}
        onPointerDown={preload}
        onFocus={preload}
        onClick={() => {
          preload();
          setOpen((o) => !o);
        }}
      >
        <Menu />
      </Button>
      {sheet ? <sheet.MobileNavSheet open={open} onOpenChange={setOpen} button={button} /> : null}
    </div>
  );
}
