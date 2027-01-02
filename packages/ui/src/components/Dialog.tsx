"use client";

import { useEffect, useId, useRef, type KeyboardEvent, type MouseEvent, type ReactNode, type RefObject, type SyntheticEvent } from "react";

import styles from "./Dialog.module.css";
import { useBackdropPress } from "./backdrop-press";
import { availableIn, dialogStops, returnTarget, trappedIndex } from "./dialog-focus";

export type DialogProps = {
  open: boolean;
  title: string;
  children?: ReactNode;
  /** The buttons at the bottom; the caller's Buttons. */
  actions?: ReactNode;
  /** Escape, or the caller's own close: the dialog never closes itself. */
  onClose: () => void;
  /** While false (work in progress) Escape does nothing. */
  dismissible?: boolean;
  /** A terminal status with no remaining user action. */
  hideClose?: boolean;
  /** Also allow a press outside this modal to dismiss it outside the editor. */
  closeOnBackdrop?: boolean;
  /** Takes the focus on opening; the first focusable element otherwise. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** An error the dialog shows above its actions (role="alert"). */
  error?: string;
  /** false: shown in the page flow, without the inert backdrop (the catalogue and previews). */
  modal?: boolean;
  /** The prototype's `.dialog.wide` (900px): print preview. `"paper"`: room for a true A4 sheet and almost the whole height. Only the editor look widens it. */
  wide?: boolean | "paper";
  /** As wide as a page of figures (1120px) where there is room, with `sheet`. */
  page?: boolean;
  /** The package's modal shell (editor look): sans title row with a close X and a divider, dimmed and blurred backdrop. */
  sheet?: boolean;
  /** The black window of the editor whose content draws its own head and edges (PickWindow): the title is for assistive technology alone. */
  bare?: boolean;
  /** Outside the editor: a title row with its own tools and a named "Zatvori" button; the content scrolls under it. */
  headed?: boolean;
  /** The controls of the title row, left of the close button; with `headed`. */
  headTools?: ReactNode;
  /** The close X's accessible name; required wording of the caller when `sheet` is set. */
  closeLabel?: string;
  /** A weighty confirmation with content of its own: more room inside and a larger title. The editor look keeps its own measures. */
  roomy?: boolean;
};

/**
 * The shared dialog (WEB-04, Z-08): a native `<dialog>`. Modal by default, so
 * the page behind is inert; Tab and Shift+Tab wrap inside it, Escape calls
 * `onClose`, and on closing the focus goes back to what opened it. A modal one says so to
 * assistive technology too (`aria-modal`, NF-3 PR-18).
 */
export function Dialog({
  open, title, children, actions, onClose, dismissible = true, hideClose = false, closeOnBackdrop = false, initialFocus, error, modal = true, wide = false, page = false, sheet = false, bare = false, headed = false, headTools, closeLabel = "Zatvori", roomy = false,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<Element | null>(null);
  const titleId = useId();
  const backdrop = useBackdropPress();
  // Every window of the app has the title row; the editor keeps its own measures.
  const titled = headed || (modal && !sheet && !bare && open && !(typeof document !== "undefined" && document.documentElement.hasAttribute("data-editor-look")));

  useEffect(() => {
    const dialog = ref.current;
    // Inline (not modal) the dialog is part of the page: open by its attribute, the focus left alone.
    if (dialog === null || !open || !modal) return;
    previousFocus.current = document.activeElement;
    if (!dialog.open) dialog.showModal();
    const preferred = initialFocus?.current ?? (sheet || headed ? closeRef.current : null);
    const first = preferred && availableIn(dialog, preferred) ? preferred : dialogStops(dialog).find((stop) => stop !== closeRef.current) ?? closeRef.current ?? dialog;
    first.focus();
    return () => {
      if (dialog.open) dialog.close();
      returnTarget(previousFocus.current, (el) => el.isConnected)?.focus();
    };
  }, [open, modal, initialFocus, sheet, headed]);

  // The browser's own Escape close is replaced by the caller's decision.
  const onCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    if (dismissible) onClose();
  };

  const onBackdropClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (!modal || !dismissible) return;
    if (!closeOnBackdrop && !document.documentElement.hasAttribute("data-editor-look")) return;
    if (backdrop.closes(event)) onClose();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDialogElement>) => {
    // Keyboard events from a nested dialog also reach the outer dialog in React.
    if (!(event.target instanceof Element) || event.target.closest("dialog") !== event.currentTarget) return;
    if (event.key === "Escape" && !modal) {
      event.preventDefault();
      if (dismissible) onClose();
      return;
    }
    // Inline, the dialog is part of the page: Tab moves on through the page.
    if (event.key !== "Tab" || !modal) return;
    const items = dialogStops(event.currentTarget);
    const next = items[trappedIndex(items.indexOf(document.activeElement as HTMLElement), items.length, event.shiftKey)];
    event.preventDefault();
    next?.focus();
  };

  if (!open) return null;
  return (
    <dialog ref={ref} data-window={modal ? "dialog" : undefined} open={modal ? undefined : true} className={[styles.dialog, modal ? "" : styles.inline, wide === "paper" ? styles.paper : wide ? styles.wide : "", page ? styles.page : "", sheet || bare ? styles.sheet : "", bare ? styles.bare : "", titled ? styles.titled : "", headed ? styles.headed : "", roomy ? styles.roomy : ""].filter(Boolean).join(" ")}
      aria-labelledby={titleId} aria-modal={modal || undefined}
      onCancel={onCancel} onKeyDown={onKeyDown} onPointerDown={backdrop.onPointerDown} onClick={onBackdropClick}>
      {sheet ? (
        <header className={styles.sheetHead}>
          <h2 id={titleId} className={styles.sheetTitle}>{title}</h2>
          <button ref={closeRef} type="button" className={styles.sheetClose} aria-label={closeLabel} onClick={onClose}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>
      ) : titled ? (
        <header className={styles.head}>
          <h2 id={titleId}>{title}</h2>
          {headTools}
          {(!hideClose || dismissible) && <button ref={closeRef} type="button" className={styles.headClose} aria-label={closeLabel} disabled={!dismissible} onClick={onClose}>
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16" /></svg>
            <span>Zatvori</span>
          </button>}
        </header>
      ) : null}
      <div className={bare ? styles.bareBody : styles.body}>
        {bare ? <h2 id={titleId} className="visually-hidden">{title}</h2> : sheet || titled ? null : <h2 id={titleId} className={styles.title}>{title}</h2>}
        {children}
        {error ? <p role="alert" className={styles.error}>{error}</p> : null}
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </dialog>
  );
}
