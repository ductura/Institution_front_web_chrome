"use client";

import { Button, uiMessagesHr } from "@ductura/ui";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { GUIDE_AGAIN } from "../../../../../../src/components/shell/nav.ts";
import { messagesHr } from "../../../../../../src/lib/i18n/messages.hr.ts";
import { bellLabels } from "../../shell/notifications/text";
import { homeText as t } from "./messages.hr";
import { useOnce } from "./stored";
import styles from "./Guide.module.css";

/**
 * Where each step points in the rail: a link by the end of its path (the base differs per host),
 * else a button by its label. The steps follow t.desk.introSteps one for one.
 */
const ANCHORS: readonly { path?: string; label?: string }[] = [
  { path: "/student/moji-zadaci" },
  { path: "/student/moji-kolegiji" },
  { path: "/student/moji-radovi" },
  { path: "/student/nastavi-pisati" },
  { label: bellLabels.button },
  { label: uiMessagesHr.sideShell.rail.more },
];

const RAIL = `nav[aria-label="${messagesHr.shell.workNav}"]`;
const MARGIN = 8;
const GAP = 16;
const PAD = 4;
/** The rail's own corner (--radius-control) when the place gives none. */
const CORNER = 5;

function anchorOf(index: number): HTMLElement | null {
  const anchor = ANCHORS[index];
  if (anchor === undefined) return null;
  if (anchor.path !== undefined) {
    const links = [...document.querySelectorAll<HTMLAnchorElement>(`${RAIL} a[href]`)];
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
 * Daniel 5. 12.: on the first visit the page dims and each place of the rail is lit in turn, with a
 * bubble beside it. Any close (Završi, Preskoči, Escape) is remembered, so it never opens again.
 * The step heading takes the focus, not a button, so no ring shows until the keyboard is used.
 */
export function Guide() {
  const [show, dismiss] = useOnce("intro", GUIDE_AGAIN, useSearchParams()?.get(GUIDE_AGAIN));
  const [index, setIndex] = useState(0);
  useEffect(() => { if (show) setIndex(0); }, [show]);
  const id = useId();
  const hole = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const veil = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const steps = t.desk.introSteps;
  const step = steps[index]!;
  const last = index === steps.length - 1;

  // The hole over the rail place and the bubble beside it, through the CSSOM (CSP has no inline styles).
  useLayoutEffect(() => {
    if (!show) return undefined;
    function place() {
      const box = bubble.current;
      const lit = hole.current;
      const dim = veil.current;
      if (box === null || lit === null) return;
      const anchor = anchorOf(index);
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
    const rail = document.querySelector(RAIL);
    const watch = typeof ResizeObserver === "function" ? new ResizeObserver(place) : null;
    if (rail !== null) watch?.observe(rail);
    addEventListener("resize", place);
    return () => {
      watch?.disconnect();
      removeEventListener("resize", place);
    };
  }, [show, index]);

  useEffect(() => {
    if (show) heading.current?.focus();
  }, [show, index]);

  if (!show) return null;

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      dismiss();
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
          <p className={styles.label}>{t.desk.introLabel}</p>
          <p className={styles.count} aria-live="polite">
            {t.desk.introStep.replace("{n}", String(index + 1)).replace("{total}", String(steps.length))}
          </p>
        </div>
        <h2 id={id} ref={heading} tabIndex={-1} className={styles.title}>{step.title}</h2>
        <p className={styles.body}>{step.body}</p>
        <div className={styles.foot}>
          <ol className={styles.dots} aria-hidden="true">
            {steps.map((item, at) => <li key={item.title} data-on={at === index ? "" : undefined} />)}
          </ol>
          <div className={styles.actions}>
            {last ? null : <Button tone="ghost" size="dense" onClick={dismiss}>{t.desk.introSkip}</Button>}
            {index > 0 ? <Button tone="secondary" size="dense" onClick={() => setIndex(index - 1)}>{t.desk.introBack}</Button> : null}
            <Button size="dense" onClick={last ? dismiss : () => setIndex(index + 1)}>{last ? t.desk.introDone : t.desk.introNext}</Button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
