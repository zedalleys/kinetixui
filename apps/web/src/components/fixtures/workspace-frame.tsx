"use client";

import * as React from "react";
import { KinetixDirectionProvider } from "@kinetixui/ui";
import { WorkspacePreview } from "./workspace-preview";
import type { WorkspacePage } from "@/lib/fixtures/workspace-fixture";

/**
 * The document inside the workspace preview's iframe.
 *
 * The same contract `playground-stage.tsx` arrived at the hard way, and for the same reasons recorded
 * there: the site chrome is hidden BY NAME inside this document only (hiding every `body` child but
 * the one holding `#main-content` would also hide `KinetixDirectionProvider`'s overlay portal); the
 * theme is written to this document's own `<html>` and re-asserted by a MutationObserver, because
 * `next-themes` runs in here too and writing once loses to it intermittently; and the markers that a
 * harness waits on are set INSIDE the effect, so a server-rendered marker cannot satisfy a wait and
 * report a stale frame as a pass. Three measurements were recorded wrong that way in Track B.
 *
 * The state comes from the query every time. There is no message channel, deliberately.
 */

const FRAME_CSS = `
html[data-kx-frame] header,
html[data-kx-frame] footer,
html[data-kx-frame] .kx-cursor-glow,
html[data-kx-frame] body > a[href="#main-content"] { display: none !important; }
html[data-kx-frame] body > div:has(#main-content) { min-height: 0 !important; }
html[data-kx-frame], html[data-kx-frame] body { background: hsl(var(--background)); }
`;

export function WorkspaceFrame({
  page,
  theme,
  dir,
}: {
  page: WorkspacePage;
  theme: "light" | "dark";
  dir: "ltr" | "rtl";
}) {
  const [applied, setApplied] = React.useState(false);

  React.useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-kx-frame", "");
    const style = document.createElement("style");
    style.setAttribute("data-kx-frame-style", "");
    style.textContent = FRAME_CSS;
    document.head.append(style);

    const apply = () => {
      root.classList.toggle("dark", theme === "dark");
      root.style.colorScheme = theme;
      root.setAttribute("dir", dir);
    };
    apply();
    const observer = new MutationObserver(() => {
      if (root.classList.contains("dark") !== (theme === "dark") || root.getAttribute("dir") !== dir) apply();
    });
    observer.observe(root, { attributes: true, attributeFilter: ["class", "dir", "style"] });
    setApplied(true);

    return () => {
      observer.disconnect();
      style.remove();
      root.removeAttribute("data-kx-frame");
    };
  }, [theme, dir]);

  return (
    <KinetixDirectionProvider dir={dir}>
      <div
        data-kx-frame-root=""
        data-kx-frame-page={page.id}
        data-kx-frame-theme={theme}
        data-kx-frame-dir={dir}
        data-kx-frame-applied={applied ? "" : undefined}
        className="min-h-dvh bg-background p-6 font-sans text-foreground"
      >
        <WorkspacePreview page={page} />
      </div>
    </KinetixDirectionProvider>
  );
}
