"use client";

import { useEffect, useState, type ReactNode } from "react";

import styles from "./PhoneBar.module.css";

/** Height of the keyboard from the visual viewport (0 without one). Same measure as the quick bar's (quick-tools.ts). */
export function keyboardInsetOf(layoutHeight: number, visual: { height: number; offsetTop: number } | null): number {
  if (visual === null) return 0;
  return Math.max(0, Math.round(layoutHeight - visual.height - visual.offsetTop));
}

export type PhoneBarLabels = {
  readonly bar: string;
  readonly structure: string;
  readonly tools: string;
  readonly insert: string;
  readonly comments: string;
  readonly panel: string;
};

export type PhoneBarProps = {
  readonly labels: PhoneBarLabels;
  readonly onStructure: () => void;
  readonly onTools: () => void;
  readonly onInsert: () => void;
  readonly onComments: () => void;
  readonly onPanel: () => void;
};

const icon = (path: ReactNode) => (
  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5"
    strokeLinecap="round" strokeLinejoin="round">{path}</svg>
);

/**
 * ED-FOKUS-TELEFON: on a phone (640 px or less) the five places of the editor in one bar at the bottom, each with its word.
 * It stands above the on-screen keyboard (`--keyboard-inset`); while the keyboard is up, the quick bar of the toolbar
 * ("Brzi alati") takes the place above the keyboard, so this bar stands over it.
 */
export function PhoneBar({ labels, onStructure, onTools, onInsert, onComments, onPanel }: PhoneBarProps) {
  const [inset, setInset] = useState(0);
  useEffect(() => {
    const measure = () => {
      const v = window.visualViewport;
      setInset(keyboardInsetOf(window.innerHeight, v ? { height: v.height, offsetTop: v.offsetTop } : null));
    };
    measure();
    window.addEventListener("resize", measure);
    window.visualViewport?.addEventListener("resize", measure);
    return () => { window.removeEventListener("resize", measure); window.visualViewport?.removeEventListener("resize", measure); };
  }, []);
  // The quick bar is drawn while the editor has the focus (with or without a keyboard); this bar stands over it.
  const [writing, setWriting] = useState(false);
  useEffect(() => {
    const check = () => setWriting(document.activeElement instanceof Element && document.activeElement.closest(".ProseMirror") !== null);
    check();
    const later = () => { setTimeout(check, 0); };
    document.addEventListener("focusin", check);
    document.addEventListener("focusout", later);
    return () => { document.removeEventListener("focusin", check); document.removeEventListener("focusout", later); };
  }, []);
  const items: readonly { key: string; label: string; onClick: () => void; draw: ReactNode }[] = [
    { key: "structure", label: labels.structure, onClick: onStructure, draw: icon(<><path d="M4 5h12M7 10h9M10 15h6" /></>) },
    { key: "tools", label: labels.tools, onClick: onTools, draw: icon(<><path d="M4 6h5M13 6h3M4 14h3M11 14h5" /><circle cx="11" cy="6" r="2" /><circle cx="9" cy="14" r="2" /></>) },
    { key: "insert", label: labels.insert, onClick: onInsert, draw: icon(<path d="M10 4v12M4 10h12" />) },
    { key: "comments", label: labels.comments, onClick: onComments, draw: icon(<path d="M4 5h12v8H9l-3 3v-3H4z" />) },
    { key: "panel", label: labels.panel, onClick: onPanel, draw: icon(<><rect x="3" y="4" width="14" height="12" rx="2" /><path d="M12 4v12" /></>) },
  ];
  return (
    <div role="toolbar" aria-label={labels.bar} className={styles.bar} data-phone-bar data-quick-bar={inset > 0 || writing ? "above" : "none"}
      style={{ ["--keyboard-inset" as string]: `${inset}px` }}
      // A press must not take the focus (and the selection) out of the text.
      onPointerDown={(e) => e.preventDefault()}>
      {items.map((item) => (
        <button key={item.key} type="button" data-phone-action={item.key} onClick={item.onClick}>
          {item.draw}<span>{item.label}</span>
        </button>
      ))}
    </div>
  );
}
