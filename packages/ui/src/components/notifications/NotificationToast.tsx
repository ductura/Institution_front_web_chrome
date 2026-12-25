"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { createPortal } from "react-dom";

import { RailArt } from "../side-shell/rail-art";
import { RailIcon, type RailIconName } from "../side-shell/rail-icons";
import { arrivalIds, type Arrival } from "./arrivals";
import { toastSpot } from "./toast-place";
import styles from "./NotificationToast.module.css";

const STAY_MS = 5000;
const LEAVE_MS = 150;
/** A downward pull longer than this puts the card away; a shorter one lets it back. */
const PULL_AWAY = 30;
const PULL_START = 8;
const SIDES = ["left", "width", "bottom"] as const;

export type NotificationToastProps = {
  arrival: Arrival;
  icon: RailIconName;
  /** What a card about several lines says, e.g. "3 nove obavijesti". */
  many: (n: number) => string;
  closeLabel: string;
  /** The bell: the card stands near it and the focus goes back to it. */
  bell: RefObject<HTMLElement | null>;
  /** The card stands on the screen: only now are its lines shown. */
  onShown: (ids: readonly string[]) => void;
  onOpen: () => void;
  onGone: () => void;
};

/**
 * The short card that tells of a new line while the person does something else. It never takes the focus or moves the page, waits while
 * the pointer, a finger or the focus is on it, and leaves by itself. Everything it says stays in the bell. It draws nothing where it
 * would cover the person's work (toast-place.ts).
 */
export function NotificationToast({ arrival, icon, many, closeLabel, bell, onShown, onOpen, onGone }: NotificationToastProps) {
  const card = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  const [focused, setFocused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const left = useRef(STAY_MS);
  const pull = useRef<{ from: number; by: number } | null>(null);
  const pulled = useRef(false);
  const gone = useRef(onGone);
  gone.current = onGone;
  const shown = useRef(onShown);
  shown.current = onShown;
  const placed = useRef(false);

  // Before the first paint, and again when the page around it changes (a confirmation comes up, a window opens, a field takes the focus).
  useLayoutEffect(() => {
    const place = () => {
      const node = card.current;
      if (node === null || node.contains(document.activeElement)) return;
      for (const side of SIDES) node.style.removeProperty(`--nt-${side}`);
      const spot = toastSpot(node, bell.current);
      placed.current = spot !== null;
      if (spot === null) return gone.current();
      const scale = node.currentCSSZoom ?? 1;
      node.dataset.place = spot.place;
      for (const side of SIDES) if (spot[side] !== undefined) node.style.setProperty(`--nt-${side}`, `${spot[side] / scale}px`);
    };
    let frame = 0;
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    };
    place();
    const watch = new MutationObserver(later);
    watch.observe(document.body, { childList: true, subtree: true });
    window.addEventListener("resize", later);
    document.addEventListener("focusin", later);
    return () => {
      cancelAnimationFrame(frame);
      watch.disconnect();
      window.removeEventListener("resize", later);
      document.removeEventListener("focusin", later);
    };
  }, [bell]);

  useEffect(() => {
    left.current = STAY_MS;
    card.current?.style.removeProperty("--nt-pull");
    setLeaving(false);
    if (placed.current && document.visibilityState !== "hidden") shown.current(arrivalIds(arrival));
  }, [arrival]);

  const held = over || focused;
  useEffect(() => {
    if (held || leaving) return undefined;
    const from = Date.now();
    const timer = setTimeout(() => setLeaving(true), left.current);
    return () => {
      clearTimeout(timer);
      left.current -= Date.now() - from;
    };
  }, [held, leaving, arrival]);

  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => gone.current(), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  const dismiss = () => {
    if (card.current?.contains(document.activeElement)) bell.current?.focus();
    setLeaving(true);
  };

  const onPointerDown = (event: PointerEvent) => {
    pulled.current = false;
    if (event.pointerType !== "mouse") pull.current = { from: event.clientY, by: 0 };
  };
  const onPointerMove = (event: PointerEvent) => {
    if (pull.current === null) return;
    pull.current.by = Math.max(0, event.clientY - pull.current.from);
    if (pull.current.by > PULL_START) pulled.current = true;
    card.current?.setAttribute("data-pull", "");
    card.current?.style.setProperty("--nt-pull", `${pull.current.by}px`);
  };
  const onPointerEnd = (event: PointerEvent) => {
    const by = pull.current?.by ?? 0;
    pull.current = null;
    card.current?.removeAttribute("data-pull");
    if (event.type === "pointerup" && by > PULL_AWAY) dismiss();
    else card.current?.style.removeProperty("--nt-pull");
  };

  const text = arrival.kind === "one" ? arrival.entry.text : many(arrival.ids.length);
  const about = arrival.kind === "one" ? arrival.entry.about : undefined;
  const body = (
    <>
      <RailArt name={icon} className={styles.icon} />
      <span className={styles.text}>{text}{about !== undefined ? <span className={styles.about}>{about}</span> : null}</span>
    </>
  );

  return createPortal(
    <div
      ref={card} role="status" className={styles.toast} data-leaving={leaving ? "" : undefined}
      onPointerEnter={() => setOver(true)} onPointerLeave={() => setOver(false)}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      // A press leaves the focus where the person was writing.
      onMouseDown={(event) => event.preventDefault()}
      onClickCapture={(event) => {
        if (!pulled.current) return;
        event.preventDefault();
        event.stopPropagation();
      }}
      onKeyDown={(event) => {
        // A short pull can end with no click after it: it must not swallow a key.
        pulled.current = false;
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        dismiss();
      }}
    >
      {arrival.kind === "one"
        ? <a className={styles.entry} href={arrival.entry.href} draggable={false} onClick={onOpen}>{body}</a>
        : <button type="button" className={styles.entry} onClick={onOpen}>{body}</button>}
      <button type="button" className={styles.close} aria-label={closeLabel} onClick={dismiss}>
        <RailIcon name="close" className={styles.closeIcon} />
      </button>
    </div>,
    document.body,
  );
}
