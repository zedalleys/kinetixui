"use client";

import * as React from "react";
import { DirectionProvider as RadixDirectionProvider } from "@radix-ui/react-direction";

export interface KinetixDirectionProviderProps {
  children?: React.ReactNode;
  dir: "ltr" | "rtl";
}

/**
 * Where this provider's overlays portal to: a `<div dir>` directly under `<body>`, one per provider.
 *
 * Overlays (Dialog, Sheet, Popover, Tooltip, menus, …) portal out of the tree that rendered them, so the
 * `dir` attribute around the trigger never reaches them — they inherit from `<body>`, which inherits from
 * `<html>`. Radix's `DirectionContext` fixes its own positioning and, for Select and the menu family, stamps
 * `dir` on the content, but Dialog, Popover, Tooltip and the rest stamp nothing, so their text, logical
 * padding and `rtl:` variants followed the document instead of the section that opened them.
 *
 * Portaling into a host that carries the provider's `dir` fixes all of them in one place, through ordinary
 * DOM inheritance: `direction`, `[dir]` selectors and Tailwind's `rtl:` variant all match an ancestor. The
 * host is a plain block with no styles, so it creates no stacking context or containing block — fixed
 * overlays position against the viewport exactly as they did from `<body>`.
 *
 * Three states, so nothing is ever committed into a host that is not in the document:
 *   `undefined`  no provider: overlays portal to `<body>` and inherit `<html dir>`, as before.
 *   `null`       a provider whose host is not attached yet (its first render, and the server): portals render
 *                nothing. Descendants' layout effects run before the provider's, so publishing the host
 *                earlier would let an overlay that mounts with the provider (an open Dialog, say) commit its DOM
 *                into a detached node, where native `autoFocus` and layout measurements are lost.
 *   an element   attached: portals render into it.
 * The switch from `null` to the element happens in the provider's layout effect, so it is applied before the
 * browser paints.
 */
const PortalContainerContext = React.createContext<HTMLElement | null | undefined>(undefined);

const useIsomorphicLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

/**
 * Every Radix primitive this library builds on (Select, DropdownMenu, Popover,
 * Tooltip, ContextMenu, Menubar, NavigationMenu, HoverCard, …) reads direction
 * from a `DirectionContext`, not from the ambient `dir` attribute — with no
 * provider in the tree it defaults hard to `"ltr"` and stamps that onto its own
 * portaled content, regardless of what `<html dir="rtl">` says. Logical-property
 * CSS (see RTL.md) mirrors layout; this is what makes Radix's own positioning
 * and portaled content agree with it. Wrap your app root in this alongside
 * setting `dir` on `<html>`:
 *
 *   <html dir={dir}>
 *     <KinetixDirectionProvider dir={dir}>{children}</KinetixDirectionProvider>
 *   </html>
 *
 * It also scopes: a provider around one section (with `dir` on that section's element) gives that section
 * its own direction, and the overlays opened from inside it portal with that direction too, without
 * touching `<html>`. The nearest provider wins.
 */
export function KinetixDirectionProvider({ dir, children }: KinetixDirectionProviderProps) {
  // Created on the client's first render, attached in a layout effect.
  const [host] = React.useState(() => (typeof document === "undefined" ? null : document.createElement("div")));
  const [attached, setAttached] = React.useState(false);

  useIsomorphicLayoutEffect(() => {
    if (!host) return;
    host.setAttribute("data-kinetix-portal", "");
    host.setAttribute("dir", dir);
    document.body.appendChild(host);
    setAttached(true);
    return () => {
      host.remove();
      setAttached(false);
    };
    // `dir` is applied by the effect below; this one only attaches, once.
  }, [host]);

  useIsomorphicLayoutEffect(() => {
    host?.setAttribute("dir", dir);
  }, [host, dir]);

  return (
    <RadixDirectionProvider dir={dir}>
      <PortalContainerContext.Provider value={attached ? host : null}>{children}</PortalContainerContext.Provider>
    </RadixDirectionProvider>
  );
}

/**
 * The element the nearest `KinetixDirectionProvider` wants overlays portaled into. `undefined` outside one
 * (portal to `<body>` as usual); `null` inside one whose host is not attached yet, in which case render
 * nothing and try again, which happens before paint. Every overlay in this library follows this; use it for a
 * custom portal so it gets the same direction.
 */
export function useKinetixPortalContainer(): HTMLElement | null | undefined {
  return React.useContext(PortalContainerContext);
}

/**
 * Wraps a primitive's `Portal` so it portals into the nearest provider's host (see above). An explicit
 * `container` still wins. Internal: every overlay in this library is built with it, which is what keeps the
 * direction rule in one place instead of in each overlay.
 */
export function withDirectionalPortal<P extends { container?: Element | DocumentFragment | null }>(
  Portal: React.ComponentType<P>,
) {
  function DirectionalPortal({ container, ...props }: P) {
    const host = useKinetixPortalContainer();
    if (host === null && !container) return null;
    return <Portal {...(props as unknown as P)} container={container ?? host} />;
  }
  DirectionalPortal.displayName = `Directional(${Portal.displayName ?? Portal.name ?? "Portal"})`;
  return DirectionalPortal;
}

/**
 * The rest of a modal surface's exit: what happens to a press on the page while the surface is still leaving.
 *
 * Internal, like `withDirectionalPortal`; shared by Sheet and Drawer and not exported from the package. An exit
 * animation keeps the surface mounted after it has closed, and Radix's layer behaves as if it were open until it
 * unmounts. The scrim is one half of that (each overlay stops taking the pointer once `data-state` is `closed`).
 * These are the other two, both measured in Chromium:
 *
 *   dismissal   Radix dismisses on the click that follows an outside press. A press on the trigger reopened the
 *               surface and the same click then closed it. A press that began while the surface was closing has
 *               nothing left to dismiss, so it is refused, and if it reopened the surface focus goes back inside:
 *               Radix only moves focus in on mount, and this surface never unmounted.
 *   focus       Radix returns focus to the trigger on unmount, which pulled it out of the control the reader had
 *               just pressed. It is left there, and only there: with no such press the trigger gets focus as before.
 */
export function useClosingPress(
  forwardedRef: React.ForwardedRef<HTMLDivElement>,
  handlers: {
    onPointerDownOutside?: (event: CustomEvent<{ originalEvent: PointerEvent }>) => void;
    onCloseAutoFocus?: (event: Event) => void;
  },
) {
  const surface = React.useRef<HTMLDivElement | null>(null);
  /** Set when the latest press began outside the surface while it was closing. */
  const press = React.useRef<{ focused: HTMLElement | null } | null>(null);
  const detach = React.useRef<(() => void) | undefined>(undefined);

  const ref = React.useCallback(
    (node: HTMLDivElement | null) => {
      detach.current?.();
      detach.current = undefined;
      if (!node) return;

      surface.current = node;
      press.current = null;
      const { ownerDocument } = node;
      // Capture, so the state is read before the press can change it.
      const onPointerDown = (event: PointerEvent) => {
        const closing = node.dataset.state === "closed" && !node.contains(event.target as Node);
        const active = ownerDocument.activeElement as HTMLElement | null;
        press.current = closing ? { focused: node.contains(active) ? active : null } : null;
      };
      ownerDocument.addEventListener("pointerdown", onPointerDown, true);

      // React 19 lets a callback ref return its own cleanup; otherwise it is called with null.
      const cleanup: unknown = typeof forwardedRef === "function" ? forwardedRef(node) : undefined;
      if (forwardedRef && typeof forwardedRef !== "function") forwardedRef.current = node;

      detach.current = () => {
        ownerDocument.removeEventListener("pointerdown", onPointerDown, true);
        if (typeof cleanup === "function") cleanup();
        else if (typeof forwardedRef === "function") forwardedRef(null);
        else if (forwardedRef) forwardedRef.current = null;
      };
    },
    [forwardedRef],
  );

  return {
    ref,
    surface,
    onPointerDownOutside: (event: CustomEvent<{ originalEvent: PointerEvent }>) => {
      handlers.onPointerDownOutside?.(event);
      const node = surface.current;
      if (!press.current || !node) return;
      event.preventDefault();
      if (node.dataset.state !== "open" || node.contains(node.ownerDocument.activeElement)) return;
      const { focused } = press.current;
      (focused && node.contains(focused) ? focused : node).focus({ preventScroll: true });
    },
    onCloseAutoFocus: (event: Event) => {
      handlers.onCloseAutoFocus?.(event);
      const node = surface.current;
      if (event.defaultPrevented || !press.current || !node) return;
      const { activeElement, body } = node.ownerDocument;
      if (activeElement && activeElement !== body && !node.contains(activeElement)) event.preventDefault();
    },
  };
}
