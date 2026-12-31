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
/** The same phone as in EditorShell. */
const PHONE = "(any-pointer: coarse) and (max-width: 920px)";

function visible(selector: string): HTMLElement | null {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(selector))) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

function measure(selector: string, zoom: number): Box | null {
  const el = visible(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: r.x / zoom - PAD, y: r.y / zoom - PAD, w: r.width / zoom + PAD * 2, h: r.height / zoom + PAD * 2 };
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

/** `focusText` puts the keyboard into the text without moving the sheet and says whether it did. */
export function SpotlightTour({ steps: all, startAt, onClose, focusText }: { steps: readonly TourStep[]; startAt?: string | null; onClose: (how: TourClose, title: string) => void; focusText?: () => boolean }) {
  // A responsive layout can hide tools and bring others back during the tour.
  const [steps, setSteps] = useState(() => all.filter((s) => visible(s.target) !== null));
  const [index, setIndex] = useState(() => Math.max(0, steps.findIndex((s) => s.title === startAt)));
  const [box, setBox] = useState<Box | null>(null);
  const [vw, setVw] = useState(0);
  const [vh, setVh] = useState(0);
  const card = useRef<HTMLDivElement>(null);
  const step = steps[index] ?? { section: "", title: "", text: "", target: "body" };
  useEffect(() => { if (steps.length === 0) onClose("dismiss", ""); }, [steps.length, onClose]);

  const work = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const stage = visible("[data-work-scroll]");
    work.current = stage;
    stage?.classList.add(styles.readingArea!);
    return () => {
      stage?.classList.remove(styles.readingArea!);
      stage?.style.removeProperty("--tour-space");
    };
  }, []);

  const place = useCallback(() => {
    const dialog = card.current;
    const overlay = dialog?.parentElement;
    if (!dialog || !overlay) return;
    // The editor can zoom the entire body. DOMRects are viewport pixels, while
    // the portal and the writing area share the same local CSS pixels.
    const zoom = overlay.getBoundingClientRect().width / overlay.offsetWidth || 1;
    setVw(window.innerWidth / zoom);
    setVh(window.innerHeight / zoom);
    const stage = work.current;
    if (stage) {
      // Keep the title and writing area visible. The grid leaves the measured
      // space below the scrolling pane, above the status bar or phone dock.
      stage.style.setProperty("--tour-space", `${dialog.offsetHeight + 24}px`);
      const rect = stage.getBoundingClientRect();
      for (const edge of ["left", "right", "top", "bottom"] as const) {
        overlay.style.setProperty(`--work-${edge}`, `${rect[edge] / zoom}px`);
      }
    }
    setBox(measure(step.target, zoom));
  }, [step.target]);

  useLayoutEffect(() => {
    visible(step.target)?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    place();
  }, [place, step.target]);
  useEffect(() => {
    const refresh = () => {
      const available = all.filter((s) => visible(s.target) !== null);
      if (available.length !== steps.length || available.some((s, i) => s !== steps[i])) {
        // Keep the current step, otherwise take the next visible one in the
        // original order. If the end disappeared, use the last visible step.
        const position = all.indexOf(step);
        const next = available.findIndex((s) => all.indexOf(s) >= position);
        setSteps(available);
        setIndex(next >= 0 ? next : Math.max(0, available.length - 1));
      }
      place();
    };
    window.addEventListener("resize", refresh);
    // Bringing the part into view can scroll an inner pane (the A4 pages) after the first measure, so follow scrolling too.
    window.addEventListener("scroll", place, true);
    // The lit part can change size on its own (the save state text changes), so follow it.
    const el = visible(step.target);
    const watch = new ResizeObserver(() => visible(step.target) ? place() : refresh());
    for (const node of [el, card.current, work.current]) {
      if (node) watch.observe(node);
    }
    return () => { window.removeEventListener("resize", refresh); window.removeEventListener("scroll", place, true); watch.disconnect(); };
  }, [all, steps, place, step]);
  // Closing leads into the text, also when the tour was started from Pomoć (ED-STUD-VODIC-FOKUS). Where the text
  // cannot take it (a locked work) the focus goes back to the opener, and on a phone too: there the text would raise
  // the keyboard and hide the bottom bar before the student chose to write. Declared before the effect that moves
  // focus onto the card, so it reads the opener first.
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
      if (!window.matchMedia?.(PHONE).matches && intoText.current?.()) return;
      if (before && before !== document.body && before.isConnected) before.focus({ preventScroll: true });
    };
  }, [shown]);
  useEffect(() => {
    card.current?.querySelector<HTMLButtonElement>("[data-next]")?.focus({ preventScroll: true });
  }, [index, step.title]);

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
  if (steps.length === 0) return null;
  return createPortal(
    <div className={styles.tour} onKeyDown={onKey}>
      {/* The sheet stays clear even while the spotlight glides between tools. */}
      <div className={styles.shade}>
        <div className={styles.veil} style={{ top: 0, left: 0, width: vw, height: Math.max(0, b.y) }} />
        <div className={styles.veil} style={{ top: b.y + b.h, left: 0, width: vw, height: Math.max(0, vh - b.y - b.h) }} />
        <div className={styles.veil} style={{ top: b.y, left: 0, width: Math.max(0, b.x), height: b.h }} />
        <div className={styles.veil} style={{ top: b.y, left: b.x + b.w, width: Math.max(0, vw - b.x - b.w), height: b.h }} />
      </div>
      {/* The lit part is visible but not clickable during the tour. */}
      <div className={styles.ring} style={{ top: b.y, left: b.x, width: b.w, height: b.h }} aria-hidden="true" />

      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        aria-describedby="tour-text"
        className={styles.card}
      >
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
