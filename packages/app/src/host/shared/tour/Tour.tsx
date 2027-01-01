"use client";

import { Button } from "@ductura/ui";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import styles from "./Tour.module.css";

// STE-NOV-4: the first-visit tour, shared. The student's home (Daniel 5. 12.) and ZAJ-2 (teacher, administrator)
// hand in their own steps, the places the steps light and the words of the bubble; whether it shows, and what
// a close remembers, is the caller's (`show`, `onClose`). The look and the behaviour are those of the home's guide.

/** Where a step points: a link of `within` by the end of its path (the base differs per host), else a button by its label. */
export type TourAnchor = { readonly path?: string; readonly label?: string };
export type TourStep = { readonly title: string; readonly body: string };
/** The bubble's words; `step` holds {n} and {total}. */
export type TourText = { readonly label: string; readonly step: string; readonly skip: string; readonly back: string; readonly next: string; readonly done: string };

/** A choice offered on the first step, such as how much of the guide the person wants. */
export type TourChoice = { readonly label: string; readonly options: readonly { readonly id: string; readonly label: string }[]; readonly value: string; readonly onChange: (id: string) => void };

export type TourProps = {
  readonly show: boolean;
  /** `finished` on the last step's button; otherwise the person skipped, at the step of that title. */
  readonly onClose: (finished: boolean, title: string) => void;
  /** Asked once when the guide opens: the title of the step to go on from. An unknown title starts at the top. */
  readonly resume?: () => string | null;
  readonly choice?: TourChoice;
  readonly steps: readonly TourStep[];
  /** One for one with `steps`; a step without a place found shows the bubble in the middle. */
  readonly anchors: readonly TourAnchor[];
  /** The selector of the navigation whose links the anchors' paths name. */
  readonly within: string;
  readonly text: TourText;
};

const MARGIN = 8;
const GAP = 16;
const PAD = 4;
/** The rail's own corner (--radius-control) when the place gives none. */
const CORNER = 5;

function anchorOf(anchors: readonly TourAnchor[], within: string, index: number): HTMLElement | null {
  const anchor = anchors[index];
  if (anchor === undefined) return null;
  if (anchor.path !== undefined) {
    const links = [...document.querySelectorAll<HTMLAnchorElement>(`${within} a[href]`)];
    return links.find((link) => link.pathname.endsWith(anchor.path!)) ?? null;
  }
  return [...document.querySelectorAll<HTMLButtonElement>("button[aria-label]")]
    .find((button) => button.getAttribute("aria-label")!.startsWith(anchor.label!)) ?? null;
}

/** The whole screen less a rounded box: the veil's clip, so the lit place stays clear and sharp. */
function cutOut(x: number, y: number, w: number, h: number, r: number): string {
  const box = `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  return `path(evenodd, "M0 0H${innerWidth}V${innerHeight}H0Z${box}")`;
}

/**
 * The page dims and each place is lit in turn, with a bubble beside it. Every close (the last step's button,
 * skip, Escape) calls `onClose`, saying whether the end was reached. The step heading takes the focus, not a button, so no ring shows until the
 * keyboard is used.
 */
export function Tour({ show, onClose, resume, choice, steps, anchors, within, text }: TourProps) {
  const [index, setIndex] = useState(0);
  const from = useRef({ resume, steps });
  useEffect(() => { from.current = { resume, steps }; });
  useEffect(() => {
    if (!show) return;
    const title = from.current.resume?.();
    setIndex(Math.max(0, from.current.steps.findIndex((item) => item.title === title)));
  }, [show]);
  const id = useId();
  const hole = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  // A shorter list (another choice) can leave the index past the end.
  const at = Math.min(index, steps.length - 1);
  const step = steps[at]!;
  const last = at === steps.length - 1;
  const skip = () => onClose(false, step.title);

  // The hole over the rail place and the bubble beside it, through the CSSOM (CSP has no inline styles).
  useLayoutEffect(() => {
    if (!show) return undefined;
    function place() {
      const box = bubble.current;
      const lit = hole.current;
      const dim = veil.current;
      if (box === null || lit === null) return;
      const anchor = anchorOf(anchors, within, at);
      const rect = anchor?.getBoundingClientRect();
      const found = rect !== undefined && rect.width > 0 && rect.height > 0;
      box.dataset.placed = found ? "beside" : "centre";
      lit.hidden = !found;
      if (!found) {
        dim?.style.removeProperty("--clip");
        return;
      }
      lit.style.setProperty("--x", `${rect.left - PAD}px`);
      lit.style.setProperty("--y", `${rect.top - PAD}px`);
      lit.style.setProperty("--w", `${rect.width + PAD * 2}px`);
      lit.style.setProperty("--h", `${rect.height + PAD * 2}px`);
      // The ring follows the place's own corner, one padding out, so the two stay concentric.
      const corner = (Number.parseFloat(getComputedStyle(anchor!).borderTopLeftRadius) || CORNER) + PAD;
      lit.style.setProperty("--r", `${corner}px`);
      dim?.style.setProperty("--clip", cutOut(rect.left - PAD, rect.top - PAD, rect.width + PAD * 2, rect.height + PAD * 2, corner));
      const width = box.offsetWidth;
      const height = box.offsetHeight;
      const x = Math.min(rect.right + PAD + GAP, innerWidth - width - MARGIN);
      const middle = rect.top + rect.height / 2;
      const y = Math.max(MARGIN, Math.min(middle - height / 2, innerHeight - height - MARGIN));
      box.style.setProperty("--x", `${Math.max(MARGIN, x)}px`);
      box.style.setProperty("--y", `${y}px`);
      // The arrow keeps pointing at the place even when the bubble is held inside the screen.
      box.style.setProperty("--arrow", `${Math.max(20, Math.min(middle - y, height - 20))}px`);
    }
    place();
    const rail = document.querySelector(within);
    const watch = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    if (rail !== null) watch?.observe(rail);
    addEventListener("resize", place);
    return () => {
      watch?.disconnect();
      removeEventListener("resize", place);
    };
  }, [show, at, anchors, within]);

  // ED-POB-07: closing hands the keyboard back to where it was. Declared before the heading takes the focus.
  useEffect(() => {
    if (!show) return undefined;
    const opener = document.activeElement;
    return () => {
      // Only a focus that was lost with the bubble; whoever closed the tour may have placed it on purpose.
      if (opener instanceof HTMLElement && opener.isConnected && document.activeElement === document.body) opener.focus();
    };
  }, [show]);
  useEffect(() => {
    if (show) heading.current?.focus();
  }, [show, at]);

  if (!show) return null;

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      skip();
      return;
    }
    if (event.key !== "Tab") return;
    // The page under the curtain is out of reach: Tab goes round the bubble.
    const items = [...(bubble.current?.querySelectorAll<HTMLElement>("button") ?? [])];
    const first = items[0];
    const end = items.at(-1);
    if (first === undefined || end === undefined) return;
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === heading.current)) {
      event.preventDefault();
      end.focus();
    } else if (!event.shiftKey && active === end) {
      event.preventDefault();
      first.focus();
    }
  }

  // On the body, so no glass ancestor (backdrop-filter) becomes the curtain's containing block.
  return createPortal(
    <div className={styles.curtain}>
      <div ref={hole} className={styles.hole} aria-hidden="true" hidden />
      <div ref={veil} className={styles.veil} aria-hidden="true" />
      <div ref={bubble} className={styles.bubble} role="dialog" aria-modal="true" aria-labelledby={id} onKeyDown={onKeyDown}>
        <div className={styles.head}>
          <p className={styles.label}>{text.label}</p>
          <p className={styles.count} aria-live="polite">
            {text.step.replace("{n}", String(at + 1)).replace("{total}", String(steps.length))}
          </p>
        </div>
        <h2 id={id} ref={heading} tabIndex={-1} className={styles.title}>{step.title}</h2>
        <p className={styles.body}>{step.body}</p>
        {at === 0 && choice !== undefined ? (
          <div className={styles.choice} role="group" aria-label={choice.label}>
            <span>{choice.label}</span>
            {choice.options.map((option) => (
              <Button key={option.id} tone={option.id === choice.value ? "secondary" : "ghost"} size="dense" aria-pressed={option.id === choice.value} onClick={() => choice.onChange(option.id)}>{option.label}</Button>
            ))}
          </div>
        ) : null}
        <div className={styles.foot}>
          <ol className={styles.dots} aria-hidden="true">
            {steps.map((item, n) => <li key={item.title} data-on={n === at ? "" : undefined} />)}
          </ol>
          <div className={styles.actions}>
            {last ? null : <Button tone="ghost" size="dense" onClick={skip}>{text.skip}</Button>}
            {at > 0 ? <Button tone="secondary" size="dense" onClick={() => setIndex(at - 1)}>{text.back}</Button> : null}
            <Button size="dense" onClick={last ? () => onClose(true, step.title) : () => setIndex(at + 1)}>{last ? text.done : text.next}</Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
