import { useEffect, useId, useRef, type ReactNode } from "react";
import { Glyph } from "./glyph";
import { alatiMessages as t } from "./messages.hr";
import css from "./alati.module.css";

export type ToolDialogProps = {
  readonly title: string;
  readonly onClose: () => void;
  /** "wide" 580 px, "wider" 920 px; otherwise 532 px. On a phone every size is a sheet from the bottom. */
  readonly size?: "wide" | "wider";
  readonly children: ReactNode;
  /** The foot of the dialog (buttons); omitted when there is none. */
  readonly foot?: ReactNode;
  /** Names the element that takes the focus first; otherwise the first button or field. */
  readonly firstFocus?: string;
};

/**
 * The package's dialog (`.fr-dialog`): a top with the title and "Zatvori", a body that scrolls, and a foot. It is
 * a native `dialog` opened modally, so Esc closes it and the focus returns to what had it. A click on the dark
 * curtain closes it as well. Mount it only while it is open.
 */
export function ToolDialog({ title, onClose, size, children, foot, firstFocus }: ToolDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    const target = firstFocus === undefined ? null : dialog.querySelector<HTMLElement>(`[data-first="${firstFocus}"]`);
    (target ?? dialog.querySelector<HTMLElement>("input, textarea, select, [data-first]") ?? dialog.querySelector<HTMLElement>("button"))?.focus();
    const cancel = (event: Event) => { event.preventDefault(); closeRef.current(); };
    dialog.addEventListener("cancel", cancel);
    return () => {
      dialog.removeEventListener("cancel", cancel);
      if (typeof dialog.close === "function" && dialog.open) dialog.close();
      before?.focus();
    };
  }, [firstFocus]);

  const classes = [css.tok, css.dialog, size === "wide" ? css.wide : "", size === "wider" ? css.wider : ""].filter(Boolean).join(" ");
  return (
    <dialog
      ref={ref}
      className={classes}
      aria-labelledby={titleId}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className={css.top}>
        <h2 id={titleId}>{title}</h2>
        <button type="button" className={css.iconBtn} aria-label={t.close} title={t.close} onClick={onClose}>
          <Glyph name="X" />
        </button>
      </div>
      <div className={css.body}>{children}</div>
      {foot === undefined ? null : <div className={css.foot}>{foot}</div>}
    </dialog>
  );
}
