"use client";

// ED-VODIC: a step-by-step tour that lights one part
// of the editor, blurs and locks the rest, and glides from part to part.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useEscLayer } from "../esc-layers";
import styles from "./SpotlightTour.module.css";

export type TourStep = { section: string; title: string; text: string; target: string };
export type TourClose = "finish" | "skip" | "dismiss";

type Box = { x: number; y: number; w: number; h: number };
const PAD = 6;
const CARD_W = 340;
/** The same phone as in EditorShell. */
const PHONE = "(any-pointer: coarse) and (max-width: 920px)";

function visible(selector: string): HTMLElement | null {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

function measure(selector: string): Box | null {
  const el = visible(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x - PAD, y: r.y - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 };
}

// The portal is a direct child of body. Keep its controls reachable, including
// when another part of the application mounts a portal during the tour.
function lockBackground(portal: HTMLElement) {
  const locked = new Set<Element>();
  const lock = (node: Element) => {
    if (node === portal || node.hasAttribute("inert")) return;
    node.setAttribute("inert", "");
    locked.add(node);
  };
  for (const child of Array.from(document.body.children)) lock(child);
  const observer = new MutationObserver((changes) => {
    for (const change of changes) {
      change.removedNodes.forEach((node) => {
        if (node instanceof Element && locked.delete(node)) node.removeAttribute("inert");
      });
      change.addedNodes.forEach((node) => {
        if (node instanceof Element && node.parentElement === document.body) lock(node);
      });
    }
  });
  observer.observe(document.body, { childList: true });
  return () => {
    observer.disconnect();
    for (const node of locked) node.removeAttribute("inert");
  };
}

/** `focusText` puts the keyboard into the text without moving the sheet; asked only when the tour had no opener. */
export function SpotlightTour({ steps: all, startAt, onClose, focusText }: { steps: readonly TourStep[]; startAt?: string | null; onClose: (how: TourClose, title: string) => void; focusText?: () => void }) {
  // A step whose part is not on the page (a closed panel, a narrow screen) is skipped for the whole tour.
  const [steps] = useState(() => all.filter((s) => visible(s.target) !== null));
  const [index, setIndex] = useState(() => Math.max(0, steps.findIndex((s) => s.title === startAt)));
  const [box, setBox] = useState<Box | null>(null);
  const [vw, setVw] = useState(0);
  const [vh, setVh] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  const step = steps[index] ?? { section: "", title: "", text: "", target: "body" };
  useEffect(() => { if (steps.length === 0) onClose("dismiss", ""); }, [steps.length, onClose]);

  const place = useCallback(() => {
    setVw(window.innerWidth);
    setVh(window.innerHeight);
    setBox(measure(step.target));
  }, [step.target]);

  useLayoutEffect(() => {
    visible(step.target)?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    place();
  }, [place, step.target]);
  useEffect(() => {
    window.addEventListener("resize", place);
    // Bringing the part into view can scroll an inner pane (the A4 pages) after the first measure, so follow scrolling too.
    window.addEventListener("scroll", place, true);
    // The lit part can change size on its own (the save state text changes), so follow it.
    const el = visible(step.target);
    const watch = el ? new ResizeObserver(place) : null;
    if (el) watch!.observe(el);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); watch?.disconnect(); };
  }, [place, step.target]);
  // Closing hands the focus back to where it was (the Pomoć button when started from there); a tour that opened by
  // itself had no opener, so it leads into the text. Not on a phone: there it would raise the keyboard and hide the
  // bottom bar before the student chose to write. Declared before the effect that moves focus onto the card, so it
  // reads the opener first.
  const shown = steps.length > 0;
  const intoText = useRef(focusText);
  useEffect(() => { intoText.current = focusText; });
  const opener = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const portal = card.current?.parentElement;
    if (!shown || !portal) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return lockBackground(portal);
  }, [shown]);
  // Restore focus after the portal is removed and the background unlocked.
  useEffect(() => {
    if (!shown) return;
    const before = opener.current;
    return () => {
      if (before && before !== document.body && before.isConnected) before.focus({ preventScroll: true });
      else if (!window.matchMedia?.(PHONE).matches) intoText.current?.();
    };
  }, [shown]);
  useEffect(() => { card.current?.querySelector<HTMLButtonElement>("[data-next]")?.focus({ preventScroll: true }); }, [index]);

  useEscLayer(shown, () => onClose("dismiss", step.title), { returnTo: false });
  const last = index === steps.length - 1;
  const next = () => (last ? onClose("finish", step.title) : setIndex((i) => i + 1));
  const back = () => setIndex((i) => Math.max(0, i - 1));

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") { e.preventDefault(); next(); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
    else if (e.key === "Tab") {
      // Focus stays on the card: the rest of the editor is locked.
      const items = Array.from(card.current?.querySelectorAll<HTMLElement>("button") ?? []);
      const i = items.indexOf(document.activeElement as HTMLElement);
      e.preventDefault();
      items[(i + (e.shiftKey ? items.length - 1 : 1)) % items.length]?.focus();
    }
  };

  const b = box ?? { x: vw / 2, y: vh / 2, w: 0, h: 0 };
  const narrow = vw < 600;
  // The card sits under the lit part, or above it when there is no room; on a phone at the bottom.
  const below = b.y + b.h + 14;
  // Kept on screen even when the lit part is taller than the window or lies past its edge.
  const cardTop = narrow ? undefined : Math.min(Math.max(12, below + 220 < vh ? below : b.y - 14 - 200), Math.max(12, vh - 220));
  const cardLeft = narrow ? undefined : Math.min(Math.max(12, b.x + b.w / 2 - CARD_W / 2), vw - CARD_W - 12);
  const arrowLeft = narrow || cardLeft === undefined ? undefined : Math.min(Math.max(18, b.x + b.w / 2 - cardLeft - 7), CARD_W - 32);
  const arrowUp = cardTop !== undefined && cardTop >= below;

  if (steps.length === 0) return null;
  return createPortal(
    <div className={styles.tour} onKeyDown={onKey}>
      {/* Four blurred panels around the lit part; they take every click. */}
      <div className={styles.veil} style={{ top: 0, left: 0, width: vw, height: Math.max(0, b.y) }} />
      <div className={styles.veil} style={{ top: b.y + b.h, left: 0, width: vw, height: Math.max(0, vh - b.y - b.h) }} />
      <div className={styles.veil} style={{ top: b.y, left: 0, width: Math.max(0, b.x), height: b.h }} />
      <div className={styles.veil} style={{ top: b.y, left: b.x + b.w, width: Math.max(0, vw - b.x - b.w), height: b.h }} />
      {/* The lit part is visible but not clickable during the tour. */}
      <div className={styles.ring} style={{ top: b.y, left: b.x, width: b.w, height: b.h }} aria-hidden="true" />

      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        className={styles.card}
        data-narrow={narrow || undefined}
        style={narrow ? undefined : { top: cardTop, left: cardLeft, width: CARD_W }}
      >
        {arrowLeft !== undefined && (
          <span className={styles.arrow} data-up={arrowUp || undefined} style={{ left: arrowLeft }} aria-hidden="true" />
        )}
        <div className={styles.meta}>
          <span>{step.section}</span>
          <span aria-live="polite">{index + 1} od {steps.length}</span>
        </div>
        <div className={styles.progress} aria-hidden="true">
          {steps.map((s, i) => <span key={s.title} data-on={i <= index || undefined} />)}
        </div>
        <h2 id="tour-title" key={`t${index}`} className={styles.title}>{step.title}</h2>
        <p id="tour-text" key={`p${index}`} className={styles.text}>{step.text}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.skip} onClick={() => onClose("skip", step.title)}>Preskoči vodič</button>
          <span className={styles.spacer} />
          {index > 0 && <button type="button" className={styles.soft} onClick={back}>Natrag</button>}
          <button type="button" data-next className={styles.next} onClick={next}>{last ? "Završi" : "Dalje"}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
