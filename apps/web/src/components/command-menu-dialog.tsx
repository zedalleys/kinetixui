"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  KbdGroup,
} from "@kinetixui/ui";
import { Blocks, Circle, FileText, Laptop, Moon, Sun, Workflow } from "lucide-react";
import { useTheme } from "next-themes";
import { analytics, type SearchResultType } from "@/lib/analytics";
import { describe, rankCommand } from "@/lib/command-search";
import type { SearchProjection } from "@/lib/search-projection";
import { loadProjection } from "@/lib/search-projection-client";
import { docsNav, mainNav } from "@/lib/site";
import { Key } from "./command-menu-key";
import { ExistingTrigger } from "./use-deferred-module";

function useSearchProjection(open: boolean) {
  const [data, setData] = React.useState<SearchProjection | null>(null);
  React.useEffect(() => {
    if (!open || data) return;
    let live = true;
    void loadProjection().then((p) => {
      if (live && p) setData(p);
    });
    return () => {
      live = false;
    };
  }, [open, data]);
  return data;
}

type CommandItemData = {
  value: string;
  title: string;
  subtitle?: string;
  keywords: string[];
  icon: React.ReactNode;
  /** the kind of destination, for `search_result_selected` — never the title or URL */
  type: SearchResultType;
  run: () => void;
};
type CommandGroupData = { heading: string; items: CommandItemData[] };

/**
 * Keeps `aria-activedescendant` on the input and the listbox pointing at the highlighted result.
 *
 * cmdk 1.1 records the highlighted item's id one step late: after a query change the attribute was either missing
 * (the first result was never announced to a screen reader) or, once results remount as the menu reorders them, the
 * id of an element that no longer exists, which axe reports as `aria-valid-attr-value`. The highlight itself
 * (`aria-selected`) is right, so this follows it.
 */
function useActiveDescendant(list: HTMLElement | null) {
  React.useEffect(() => {
    const input = list?.closest("[cmdk-root]")?.querySelector<HTMLElement>("[cmdk-input]");
    if (!list || !input) return;
    const sync = () => {
      const id = list.querySelector<HTMLElement>('[cmdk-item][aria-selected="true"]')?.id;
      for (const el of [input, list]) {
        if (id && el.getAttribute("aria-activedescendant") !== id) el.setAttribute("aria-activedescendant", id);
        else if (!id && el.hasAttribute("aria-activedescendant")) el.removeAttribute("aria-activedescendant");
      }
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected", "aria-activedescendant"] });
    return () => observer.disconnect();
  }, [list]);
}

/** The search dialog itself. Its trigger and shortcut are in `command-menu.tsx`, which loads this on first use. */
export function CommandMenuDialog({
  open,
  onOpenChange: setOpen,
  button,
  mod,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  button: React.RefObject<HTMLButtonElement | null>;
  mod: "⌘" | "Ctrl";
}) {
  const router = useRouter();
  const { setTheme } = useTheme();
  const extra = useSearchProjection(open);

  const run = React.useCallback((item: Pick<CommandItemData, "type" | "run">) => {
    setOpen(false);
    analytics.track("search_result_selected", { target: item.type, source: "header", location: "command_menu" });
    item.run();
  }, [setOpen]);

  const [query, setQuery] = React.useState("");
  const [list, setList] = React.useState<HTMLDivElement | null>(null);
  useActiveDescendant(list);
  React.useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  /*
    Every destination as data, so the groups can be ordered by their best match. cmdk ranks the items inside a group
    with `rankCommand`, but its own group reordering does not take effect here (measured: an exact "Commerce" use case
    stayed below two blocks that only mention commerce), and the first item is the one Enter runs. So a group with an
    exact match moves up; with no query the order is the familiar one. Every item has a unique `value` (two groups may
    share a title) and its title as `keywords[0]`, which is what `rankCommand` ranks on.
  */
  const groups = React.useMemo((): CommandGroupData[] => {
    const go = (href: string) => () => router.push(href);
    const list: CommandGroupData[] = [
      { heading: "Links", items: mainNav.map((i) => ({ value: `link:${i.href}`, title: i.title, keywords: [i.title], icon: <Circle />, type: "link" as const, run: go(i.href) })) },
      ...docsNav.map((g) => ({
        heading: g.title,
        items: g.items.map((i) => ({
          value: `docs:${i.href}`,
          title: i.title,
          keywords: [i.title, ...(extra?.componentKeywords[i.href] ?? [])],
          icon: <FileText />,
          type: (i.href.startsWith("/docs/components/") ? "component" : "docs") as SearchResultType,
          run: go(i.href),
        })),
      })),
      ...(extra
        ? [
            { heading: "Blocks", entries: extra.blocks, icon: <Blocks /> },
            { heading: "Use cases", entries: extra.useCases, icon: <Workflow /> },
          ].map((g) => ({
            heading: g.heading,
            items: g.entries.map((e) => ({
              value: e.id,
              title: e.title,
              subtitle: `${e.context} · ${e.description}`,
              keywords: [e.title, e.context, ...e.keywords, describe(e.description)],
              icon: g.icon,
              type: (e.type === "use-case" ? "use_case" : e.type) as SearchResultType,
              run: go(e.href),
            })),
          }))
        : []),
      {
        heading: "Theme",
        items: (
          [
            ["light", "Light", <Sun key="i" />],
            ["dark", "Dark", <Moon key="i" />],
            ["system", "System", <Laptop key="i" />],
          ] as const
        ).map(([id, title, icon]) => ({ value: `theme:${id}`, title, keywords: [title, "theme"], icon, type: "theme" as const, run: () => setTheme(id) })),
      },
    ];
    const nonEmpty = list.filter((g) => g.items.length > 0);
    if (!query.trim()) return nonEmpty;
    const best = (g: CommandGroupData) => Math.max(...g.items.map((i) => rankCommand(i.value, query, i.keywords)));
    return nonEmpty
      .map((g, order) => ({ g, order, score: best(g) }))
      .sort((x, y) => y.score - x.score || x.order - y.order)
      .map((x) => x.g);
  }, [extra, query, router, setTheme]);

  // The library CommandDialog: a Radix modal that traps Tab, makes the page behind inert, closes on Esc (which the
  // footer below promises), carries the dialog's name and returns focus to the trigger on close, after ⌘K as well as
  // after a click.
  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Search the docs"
      commandProps={{ label: "Command menu", filter: rankCommand }}
      trigger={<ExistingTrigger button={button} />}
    >
      <CommandInput placeholder="Type a command or search…" value={query} onValueChange={setQuery} />
      <CommandList ref={setList}>
        <CommandEmpty>No results found.</CommandEmpty>
        {groups.map((g) => (
          <CommandGroup key={g.heading} heading={g.heading}>
            {g.items.map((item) => (
              // cmdk reads `keywords` when an item mounts, so the key changes once when the projection's business
              // terms arrive, and the component items re-register with them
              <CommandItem key={`${item.value}${extra ? ":terms" : ""}`} value={item.value} keywords={item.keywords} onSelect={() => run(item)}>
                {item.icon}
                {item.subtitle ? (
                  <span className="flex min-w-0 flex-col">
                    <span>{item.title}</span>
                    <span className="text-body-sm text-muted-foreground">{item.subtitle}</span>
                  </span>
                ) : (
                  item.title
                )}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border px-3 py-2 text-body-sm text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <KbdGroup>
            <Key>↑</Key>
            <Key>↓</Key>
          </KbdGroup>
          to navigate
        </span>
        <span className="flex items-center gap-1.5">
          <Key>↵</Key>
          to select
        </span>
        <span className="flex items-center gap-1.5">
          <Key>Esc</Key>
          to close
        </span>
        <span className="ms-auto flex items-center gap-1.5">
          <KbdGroup>
            <Key>{mod}</Key>
            <Key>K</Key>
          </KbdGroup>
          or
          <Key>/</Key>
        </span>
      </div>
    </CommandDialog>
  );
}
