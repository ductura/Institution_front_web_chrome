"use client";

// The dialog of the replay, copied from the approved prototype (`dialog`, `.dh`, `.db`, `.post`, `.izb`): the browser's own modal
// dialog, so what is behind it cannot be reached. Focus goes to `initialFocus`, else to the close button as in the prototype,
// Escape and a click beside it close it, and the focus goes back to what opened it. Its keys never reach the replay behind it.
// With something typed and not saved (`unsaved`) it asks before it closes.
import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";

import { useBackdropPress } from "@ductura/ui";

import { KindIcon } from "./KindIcon";
import { trackMessages as tm } from "./messages.hr";
import styles from "./ReplayDialog.module.css";

const FOCUSABLE = "summary, button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [href], [tabindex]:not([tabindex='-1'])";

const AskToClose = createContext<() => void>(() => undefined);

/** A button of the dialog that closes it as its close button does: it asks first when something typed is not saved. */
export function CloseButton({ children }: { children: ReactNode }) {
  return <button type="button" onClick={useContext(AskToClose)}>{children}</button>;
}

export function ReplayDialog({ id, title, onClose, initialFocus, sheet = false, unsaved = false, children }: {
  /** Something typed in it would be lost by closing it. */
  unsaved?: boolean;
  /** It shows a sheet of paper, so it is as wide as one. */
  sheet?: boolean; id?: string; title: string; onClose: () => void; initialFocus?: RefObject<HTMLElement | null>; children: ReactNode;
}) {
  const name = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const stops = () => [...(ref.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((el) => el.tabIndex >= 0 && el.closest("[hidden]") === null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    const from = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // A browser with no modal dialogs still shows it; Tab and Escape are kept below in either case.
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    (initialFocus?.current ?? stops()[0])?.focus();
    return () => {
      if (typeof dialog.close === "function" && dialog.open) dialog.close();
      if (from?.isConnected) from.focus();
    };
  }, [initialFocus]);
  const backdrop = useBackdropPress();
  const [asked, setAsked] = useState(false);
  const asking = asked && unsaved;
  const stay = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => { if (asking) stay.current?.focus(); }, [asking]);
  const askToClose = () => {
    if (!unsaved) onClose();
    else if (asking) stay.current?.focus();
    else setAsked(true);
  };
  const goOn = () => {
    setAsked(false);
    (initialFocus?.current ?? stops()[0])?.focus();
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDialogElement>) => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); if (asking) goOn(); else askToClose(); return; }
    if (e.key !== "Tab") return;
    const all = stops();
    const first = all[0];
    const last = all[all.length - 1];
    if (first === undefined || last === undefined) { e.preventDefault(); return; }
    const at = document.activeElement as HTMLElement | null;
    if (e.shiftKey ? at === first || !all.includes(at!) : at === last || !all.includes(at!)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  };
  return (
    <dialog ref={ref} id={id} className={sheet ? "s-listom" : undefined} data-rp-dialog="" aria-labelledby={name} onKeyDown={onKeyDown}
      onCancel={(e) => { e.preventDefault(); askToClose(); }} onPointerDown={backdrop.onPointerDown}
      onClick={(e) => { if (backdrop.closes(e)) askToClose(); }}>
      <div className="dh">
        <h2 id={name}>{title}</h2>
        <button type="button" className="q" aria-label={tm.dialogClose} onClick={askToClose}><KindIcon name="close" /></button>
      </div>
      {asking && <div className={styles.unsaved} role="group" aria-labelledby={`${name}-unsaved`}>
        <span id={`${name}-unsaved`}>{tm.dialogUnsaved}</span>
        <div className="izb">
          <button ref={stay} type="button" aria-describedby={`${name}-unsaved`} onClick={goOn}>{tm.dialogGoOn}</button>
          <button type="button" onClick={onClose}>{tm.dialogDiscard}</button>
        </div>
      </div>}
      <AskToClose value={askToClose}><div className="db">{children}</div></AskToClose>
    </dialog>
  );
}

/** One row of a dialog (`.post`): the words on the left, the control on the right. */
export function Post({ label, note, className = "", children }: { label: string; note?: string; className?: string; children: ReactNode }) {
  return <div className={`post ${className}`.trim()}><span>{label}{note !== undefined && <small>{note}</small>}</span>{children}</div>;
}

/** One choice of a few (`.izb`); the one chosen is pressed. */
export function Choice<T extends string | number>({ label, value, options, onPick }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (value: T) => void;
}) {
  return (
    <div className="izb" role="group" aria-label={label}>
      {options.map(([key, text]) => <button key={key} type="button" aria-pressed={key === value} onClick={() => onPick(key)}>{text}</button>)}
    </div>
  );
}

/** A switch over a whole row: the words are its label. */
export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="post"><span>{label}</span><input type="checkbox" aria-label={label} checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} /></label>
  );
}
