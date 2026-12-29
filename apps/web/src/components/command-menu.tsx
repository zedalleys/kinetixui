"use client";

import * as React from "react";
import { Button, KbdGroup } from "@kinetixui/ui";
import { Search } from "lucide-react";
import { loadProjection } from "@/lib/search-projection-client";
import { Key } from "./command-menu-key";
import { useDeferredModule } from "./use-deferred-module";

/** "⌘" on Apple platforms, "Ctrl" everywhere else. Resolves after mount to keep
 *  SSR output stable; renders the neutral "Ctrl" until then. */
function useModKey() {
  const [mod, setMod] = React.useState<"⌘" | "Ctrl">("Ctrl");
  React.useEffect(() => {
    const platform =
      (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
      navigator.platform ||
      "";
    if (/mac|iphone|ipad|ipod/i.test(platform)) setMod("⌘");
  }, []);
  return mod;
}

export function CommandMenu() {
  const [open, setOpen] = React.useState(false);
  const openRef = React.useRef(open);
  React.useEffect(() => {
    openRef.current = open;
  }, [open]);
  const mod = useModKey();
  const button = React.useRef<HTMLButtonElement>(null);
  const [dialog, preload] = useDeferredModule(
    () => import(/* webpackPrefetch: true */ "./command-menu-dialog"),
    () => setOpen(false),
  );
  React.useEffect(() => {
    if (open) preload();
  }, [open, preload]);
  // start fetching the dialog and the search projection as soon as the reader heads for the menu
  const warm = () => {
    preload();
    void loadProjection();
  };

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || e.key === "/") {
        if (
          (e.target instanceof HTMLElement && e.target.isContentEditable) ||
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement
        )
          return;
        // Not over another open dialog, such as the mobile menu: two stacked modals fight over focus, and closing
        // this one handed focus to its trigger in the header behind the other, which that dialog hides from AT.
        if (!openRef.current && document.querySelector('[role="dialog"][data-state="open"]')) return;
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  return (
    <>
      {/*
        One trigger at every width. Below `sm` it collapses to a square icon button rather than being hidden: phones
        had no site search at all, and a second trigger would have meant a second instance of this component and a
        second global ⌘K listener, which toggles the dialog twice. The visible text becomes `sr-only` instead of
        being removed, so the accessible name starts with the same "Search…" at every width (the shortcut keys join
        it where they are shown, so the name always contains the visible label).
      */}
      <Button
        ref={button}
        variant="Outline"
        size="sm"
        className="kx-hit size-9 p-0 text-body-md font-normal text-muted-foreground sm:h-9 sm:w-56 sm:justify-start sm:gap-2 sm:px-3"
        aria-haspopup="dialog"
        aria-expanded={open}
        data-state={open ? "open" : "closed"}
        onClick={() => setOpen((o) => !o)}
        onPointerEnter={warm}
        onFocus={warm}
      >
        <Search aria-hidden />
        <span className="sr-only sm:not-sr-only sm:flex-1 sm:text-start">Search…</span>
        <KbdGroup className="pointer-events-none hidden sm:inline-flex">
          <Key>{mod}</Key>
          <Key>K</Key>
        </KbdGroup>
      </Button>
      {dialog ? <dialog.CommandMenuDialog open={open} onOpenChange={setOpen} button={button} mod={mod} /> : null}
    </>
  );
}
