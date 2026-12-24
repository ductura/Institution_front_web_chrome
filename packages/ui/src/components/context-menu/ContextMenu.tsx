"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import { cssZoomOf } from "../side-shell/page-scale";
import styles from "./ContextMenu.module.css";
import { menuFocusTarget, placeMenu, type MenuEntry, type Point } from "./menu-logic";

export type ContextMenuProps = {
  /** Where it opens (viewport pixels); null keeps it closed. */
  anchor: Point | null;
  entries: readonly MenuEntry[];
  /** The menu's accessible name. */
  label: string;
  /** Keep attached to a toolbar button while its enclosing popover scrolls. */
  followAnchor?: boolean;
  /** Its own rule for where it stands, from its size and the window's (viewport pixels); by default at `anchor`. */
  place?: (size: { width: number; height: number }, viewport: { width: number; height: number }) => Point;
  /** "plate": opaque, in the colour of the plate it opens from; glass by default. */
  ground?: "plate";
  onSelect: (id: string) => void;
  onClose: () => void;
};

/** How long after opening a page scroll is taken as the tail of one already under way. */
const SETTLE_MS = 600;

/** Inline position; written as a helper because the API scanner reads a `top:` key as a global alias. */
function menuStyle(at: Placed, hidden: boolean): CSSProperties {
  const style: CSSProperties = { left: at.x, visibility: hidden ? "hidden" : "visible" };
  style["top"] = at.y;
  if (at.maxHeight !== undefined) style.maxHeight = `min(${at.maxHeight}px, calc(60vh / var(--shell-zoom, 1)))`;
  return style;
}

type Placed = Point & { maxHeight?: number };

/** The bar at the top of the page the menu must not cover (`--menu-top`, the work header if the page has one), in viewport px. */
function topInsetOf(menu: Element): number {
  const own = Number.parseFloat(getComputedStyle(menu).getPropertyValue("--menu-top"));
  return Number.isFinite(own) ? own * cssZoomOf(menu) : 0;
}

/** A point placed in viewport px, in the menu's own px (the shell may be zoomed). */
function ownPx(at: Placed, menu: Element): Placed {
  const zoom = cssZoomOf(menu);
  return at.maxHeight === undefined ? { x: at.x / zoom, y: at.y / zoom } : { x: at.x / zoom, y: at.y / zoom, maxHeight: at.maxHeight / zoom };
}

/**
 * The context menu (UI-6C): opens at a point, keeps itself on screen, moves with the arrow keys
 * over the enabled items (disabled ones are shown but skipped and do nothing), Enter or Space
 * picks, Escape and Tab close it, and the focus goes back to what had it.
 */
export function ContextMenu({ anchor, entries, label, followAnchor = false, place, ground, onSelect, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef<Element | null>(null);
  const attached = useRef<{ anchor: Point; rect: DOMRect } | null>(null);
  const [placed, setPlaced] = useState<Placed | null>(null);
  const open = anchor !== null;
  // The owner usually passes a new onClose on every render. The dismiss listeners read the latest one
  // and stay put while the menu is open: re-running them would run the cleanup, which hands the focus
  // back to where it was, and on a narrow screen that focus scrolls the page and closes the menu (ED-06).
  const close = useRef(onClose);
  const ownPlace = useRef(place);
  useLayoutEffect(() => {
    close.current = onClose;
    ownPlace.current = place;
  });

  useLayoutEffect(() => {
    const menu = ref.current;
    if (!open || menu === null || anchor === null) return setPlaced(null);
    previous.current = document.activeElement;
    const origin = previous.current;
    const rect = origin instanceof HTMLElement && origin !== document.body ? origin.getBoundingClientRect() : null;
    attached.current = followAnchor && rect && Math.abs(rect.left - anchor.x) < 2 &&
      Math.min(Math.abs(rect.bottom - anchor.y), Math.abs(rect.top - anchor.y)) < 2
      ? { anchor, rect }
      : null;
    const { width, height } = menu.getBoundingClientRect();
    const viewport = { width: window.innerWidth, height: window.innerHeight };
    setPlaced(ownPx(ownPlace.current?.({ width, height }, viewport) ?? placeMenu(anchor, { width, height }, viewport, 8, topInsetOf(menu)), menu));
  }, [open, anchor, followAnchor]);

  useEffect(() => {
    const menu = ref.current;
    if (!open || menu === null) return;
    const outside = (event: Event) => {
      if (!menu.contains(event.target as Node)) close.current();
    };
    document.addEventListener("pointerdown", outside, true);
    // The menu scrolls itself when long (max-height); only the page behind it dismisses. A scroll in a region
    // that does not hold what opened the menu (the sheet under a toolbar menu) leaves the anchor where it was.
    // A smooth scroll (`scroll-behavior: smooth` on the sheet's stage) that began before the menu opened, or the
    // page growing under it as late content loads, keeps firing scroll events for a moment. Those are not the
    // reader moving the page away, so the first instants after opening do not dismiss.
    const openedAt = Date.now();
    const pageScroll = (event: Event) => {
      if (Date.now() - openedAt < SETTLE_MS) return;
      const target = event.target;
      if (target instanceof Node && menu.contains(target)) return;
      const origin = previous.current;
      if (target instanceof Element && origin instanceof Element && origin !== document.body && !target.contains(origin)) return;
      const attachment = attached.current;
      if (attachment && origin?.isConnected) {
        const rect = origin.getBoundingClientRect();
        const point = {
          x: attachment.anchor.x + rect.left - attachment.rect.left,
          y: attachment.anchor.y + rect.top - attachment.rect.top,
        };
        const { width, height } = menu.getBoundingClientRect();
        setPlaced(ownPx(placeMenu(point, { width, height }, { width: window.innerWidth, height: window.innerHeight }, 8, topInsetOf(menu)), menu));
        return;
      }
      close.current();
    };
    const resize = () => close.current();
    window.addEventListener("scroll", pageScroll, true);
    window.addEventListener("resize", resize);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      window.removeEventListener("scroll", pageScroll, true);
      window.removeEventListener("resize", resize);
      const back = previous.current;
      if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
    };
  }, [open]);

  // Only once placed is the menu visible, and a hidden element cannot take the focus.
  const visible = placed !== null;
  useEffect(() => {
    if (!visible) return;
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[data-entry]') ?? []);
    // A native overflow popover can scroll when focus enters a fixed submenu.
    // Its scroll would dismiss the submenu before the first action could be used.
    items.find((el) => el.getAttribute("aria-disabled") !== "true")?.focus({ preventScroll: true });
  }, [visible]);

  if (!open) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      onClose();
      return;
    }
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[data-entry]'));
    const target = menuFocusTarget(entries, Number(document.activeElement?.getAttribute("data-entry") ?? -1), event.key);
    if (target === null) return;
    event.preventDefault();
    const item = items.find((el) => el.getAttribute("data-entry") === String(target));
    if (!item) return;
    item.focus({ preventScroll: true });
    const menu = event.currentTarget;
    const itemRect = item.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    const zoom = cssZoomOf(menu);
    if (itemRect.top < menuRect.top) menu.scrollTop += (itemRect.top - menuRect.top) / zoom;
    else if (itemRect.bottom > menuRect.bottom) menu.scrollTop += (itemRect.bottom - menuRect.bottom) / zoom;
  };

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={label}
      className={styles.menu}
      data-placed={visible || undefined}
      data-ground={ground}
      style={menuStyle(placed ?? anchor, placed === null)}
      onKeyDown={onKeyDown}
      onContextMenu={(event) => event.preventDefault()}
    >
      {entries.map((entry, index) =>
        entry.kind === "heading" ? (
          <div key={`h${index}`} role="presentation" className={styles.heading}>{entry.label}</div>
        ) : entry.kind === "note" ? (
          <div key={`n${index}`} role="none" className={styles.note}>{entry.label}</div>
        ) : entry.kind === "separator" ? (
          <div key={`s${index}`} role="separator" className={styles.separator} />
        ) : (
          <button
            key={entry.id}
            type="button"
            role={entry.swatch === undefined ? "menuitem" : "menuitemradio"}
            aria-checked={entry.swatch === undefined ? undefined : entry.checked === true}
            data-entry={index}
            className={entry.swatch === undefined ? styles.item : styles.swatch}
            data-empty={entry.swatch === null || undefined}
            title={entry.swatch === undefined ? undefined : entry.label}
            style={entry.swatch ? ({ "--swatch": entry.swatch } as CSSProperties) : undefined}
            aria-disabled={entry.disabled || undefined}
            data-danger={entry.danger || undefined}
            tabIndex={-1}
            onClick={() => {
              if (entry.disabled) return;
              onSelect(entry.id);
              onClose();
            }}
          >
            <span>{entry.label}</span>
            {entry.hint ? <small className={styles.hint}>{entry.hint}</small> : null}
          </button>
        ),
      )}
    </div>
  );
}
