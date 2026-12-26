"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";

import { editorPanelLayoutsHr as t } from "@/lib/i18n/messages.hr";

import { requestDialog, useDialogOffered } from "../commands/dialog-request";
import { OglIcon } from "../ogl-dialog/parts";
import { LAYOUTS, type PanelLayout } from "./preferences";
import styles from "./PrikazMenu.module.css";

/** The class of a menu item, for the settings entry that stands in the same menu (PanelSettings). */
export const PRIKAZ_ITEM = styles.item;

/**
 * ED-PRIKAZ: what the rail foot's "Prikaz" opens. The way of listing is a choice of items with a check mark on the current one,
 * then the one window of view modes (ED-POB-69)
 * and the entry that opens "Prilagodi panel" (`settings`). Arrow keys, Home and End move between items; Escape is the disclosure's.
 */
export function PrikazMenu({ layout, onLayout, settings, onPicked }: {
  layout: PanelLayout;
  onLayout?: (layout: PanelLayout) => void;
  settings: ReactNode;
  /** A way of listing was chosen: the menu closes. */
  onPicked?: () => void;
}) {
  const menu = useRef<HTMLDivElement>(null);
  const reading = useDialogOffered("reading");
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.target instanceof Element) || !event.currentTarget.contains(event.target)) return;
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>("[role^=\"menuitem\"]:not(:disabled)")];
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = event.key === "ArrowDown" ? (at + 1) % items.length : event.key === "ArrowUp" ? (at <= 0 ? items.length - 1 : at - 1)
      : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : -1;
    if (next < 0 || items.length === 0) return;
    event.preventDefault();
    items[next]?.focus();
  };
  return <div ref={menu} className={styles.menu} data-rail-view-menu="" role="menu" aria-label={t.layout} onKeyDown={move}>
    <div className={styles.head} aria-hidden="true">{t.layout}</div>
    {LAYOUTS.map((option) => <button key={option} type="button" role="menuitemradio" aria-checked={option === layout} className={styles.item}
      data-rail-layout={option} onClick={() => { onLayout?.(option); onPicked?.(); }}>
      <span>{t.variants.left[option]}</span>{option === layout && <span className={styles.check}><OglIcon name="Check" size={16} /></span>}
    </button>)}
    <hr className={styles.rule} />
    {reading && <button type="button" role="menuitem" className={styles.item} data-rail-reading=""
      onClick={() => { onPicked?.(); requestDialog("reading"); }}>
      <OglIcon name="Eye" size={17} /><span>{t.reading}</span>
    </button>}
    {settings}
  </div>;
}
