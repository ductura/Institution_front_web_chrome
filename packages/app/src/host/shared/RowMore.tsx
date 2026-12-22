"use client";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import css from "./RowMore.module.css";

export type RowMoreAction = {
  readonly label: string;
  /** The full accessible name when the visible label is shorter ("Odbij zamjenu za Ana Ogledna"). */
  readonly name?: string;
  /** Cannot be undone, or takes something away: always last, behind a line. */
  readonly danger?: boolean;
  readonly run: () => void;
};

type RowMoreProps = {
  readonly label: string;
  /** The trigger's full name, for a list where every row has one ("Više za Ana Ogledna"). */
  readonly name: string;
  readonly disabled?: boolean;
  readonly actions: readonly RowMoreAction[];
  /** The row's one main action; it shares the line with the trigger. */
  readonly children?: ReactNode;
};

/**
 * The end of a row: its one main action and "Više". The rest opens in the page, under the button, and moves the
 * rows below; it never covers text (DIZAJN-PRAVILA §5/2, §5/3). No measuring, no floating layer.
 */
export function RowMore({ label, name, disabled, actions, children }: RowMoreProps) {
  const panel = useId();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const region = useRef<HTMLDivElement>(null);
  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !region.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("click", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("click", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  const ordered = [...actions.filter((action) => !action.danger), ...actions.filter((action) => action.danger)];
  return (
    <div className={css.root} data-open={open || undefined} onKeyDown={(event) => {
      if (!open || event.key !== "Escape" || event.nativeEvent.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      close();
    }}>
      <div className={css.line}>
        {children}
        <button type="button" ref={trigger} className={css.trigger} disabled={disabled} aria-label={name}
          aria-expanded={open} aria-controls={panel} onClick={() => setOpen((was) => !was)}>
          {label}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      </div>
      <div ref={region} className={css.track} inert={!open} aria-hidden={!open}>
        <div className={css.clip}>
          <div className={css.actions} id={panel} role="group" aria-label={name}>
            {ordered.map((action) => (
              // Focus goes back to the trigger first, so a dialog the action opens returns there when it closes.
              <button key={action.name ?? action.label} type="button" aria-label={action.name}
                data-danger={action.danger || undefined} onClick={() => { close(); action.run(); }}>{action.label}</button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
