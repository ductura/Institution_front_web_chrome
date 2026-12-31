import { Dialog } from "@ductura/ui";
import { useEffect, useRef, useState, type ButtonHTMLAttributes } from "react";
import { longDay } from "./week";
import type { useTaskDates } from "./task-dates";
import css from "./DeadlinePreview.module.css";

type Events = ReturnType<typeof useTaskDates>["events"];

/** A short tap selects the day. A hold or Shift+F10 only previews it. */
export function useDeadlinePreview(events: Events, choose: (day: string) => void) {
  const [day, show] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const held = useRef("");
  const cancel = () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  };
  useEffect(() => {
    window.addEventListener("blur", cancel);
    return () => { cancel(); window.removeEventListener("blur", cancel); };
  }, []);
  const bind = (date: string): ButtonHTMLAttributes<HTMLButtonElement> => ({
    className: css.date,
    "aria-keyshortcuts": "Shift+F10",
    onPointerDown(e) {
      cancel();
      held.current = "";
      if (e.button !== 0 || !e.isPrimary) return;
      const button = e.currentTarget;
      timer.current = window.setTimeout(() => {
        if (!button.isConnected) return;
        held.current = date;
        button.focus({ preventScroll: true });
        show(date);
      }, 550);
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerMove: cancel,
    onPointerCancel: cancel,
    onBlur: cancel,
    onKeyDown(e) {
      if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
        e.preventDefault();
        cancel();
        show(date);
      }
    },
    onContextMenu(e) { if (held.current === date || timer.current !== undefined) e.preventDefault(); },
    onClick(e) {
      cancel();
      if (held.current === date && e.detail) {
        e.stopPropagation();
        held.current = "";
        return;
      }
      choose(date);
    },
  });
  const entries = events.get(day);
  const dialog = day && <Dialog open sheet closeOnBackdrop title={longDay(day)} onClose={() => show("")}>
    <div className={css.preview}>
      {entries?.length ? entries.map(({ key, label }) => <p key={key}>{label}</p>) : <p>Nema rokova za ovaj datum.</p>}
      <button type="button" onClick={() => { show(""); choose(day); }}>Prikaži zadatke</button>
    </div>
  </Dialog>;
  return { bind, dialog };
}
