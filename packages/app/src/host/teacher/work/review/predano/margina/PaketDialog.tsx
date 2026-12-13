"use client";

// P1 (margina): the dialog of the package, a native <dialog> opened with showModal() so focus is trapped and Escape
// works as the platform does it. Structure as in the package: top (title, close), body, foot. Focus goes to the
// element marked data-first (else the first button) and returns to the opener on close.
import { useEffect, useRef, type ReactElement, type ReactNode } from "react";

import { Glyph } from "./icons";
import { marginaMessages as t } from "./messages.hr";
import styles from "./margina.module.css";

export type PaketDialogProps = {
  readonly title: string;
  readonly size?: "normal" | "wide" | "wider";
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly footer?: ReactNode;
};

export function PaketDialog({ title, size = "normal", onClose, children, footer }: PaketDialogProps): ReactElement {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return undefined;
    opener.current = document.activeElement;
    if (!dialog.open) dialog.showModal();
    const first = dialog.querySelector<HTMLElement>("[data-first]") ?? dialog.querySelector<HTMLElement>("button");
    first?.focus();
    return () => {
      if (dialog.open) dialog.close();
      const back = opener.current;
      if (back instanceof HTMLElement && back.isConnected) back.focus();
    };
  }, []);

  const className = [styles.dlg, size === "wide" ? styles.wide : "", size === "wider" ? styles.wider : ""].filter(Boolean).join(" ");
  return (
    <dialog
      ref={ref}
      className={className}
      aria-labelledby="margina-heading"
      onCancel={(event) => { event.preventDefault(); closeRef.current(); }}
      onMouseDown={(event) => { if (event.target === ref.current) closeRef.current(); }}
    >
      <div className={styles.dtop}>
        <h2 id="margina-heading">{title}</h2>
        <button type="button" className={styles.iconBtn} aria-label={t.close} onClick={onClose}><Glyph name="x" /></button>
      </div>
      <div className={styles.dbody}>{children}</div>
      {footer ? <div className={styles.dfoot}>{footer}</div> : null}
    </dialog>
  );
}
