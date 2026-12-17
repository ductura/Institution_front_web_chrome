import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";

import { searchMessages as sm } from "./search.messages.hr";
import styles from "./Dialogs.module.css";

const FOCUSABLE = "button:not(:disabled), input:not(:disabled), select:not(:disabled), [href], [tabindex]:not([tabindex='-1'])";

/**
 * The dialog of the replay (REP-4): over the whole screen, on its own, in the prototype's dark frame. Focus goes in on opening
 * (to `initialFocus`, else the first control), Tab stays inside, Escape closes, and focus goes back to where it was.
 * Its keys are its own: nothing that is pressed in it reaches the replay behind it.
 */
export function Dialog({ title, onClose, initialFocus, children }: {
  title: string; onClose: () => void; initialFocus?: RefObject<HTMLElement | null>; children: ReactNode;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  // Read while rendering: an `autoFocus` inside would already have taken the focus by the time an effect runs.
  const [from] = useState(() => (typeof document !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null));
  useEffect(() => {
    (initialFocus?.current ?? box.current?.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    return () => { if (from?.isConnected) from.focus(); };
  }, [initialFocus, from]);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.key === "Escape") { e.preventDefault(); closeRef.current(); return; }
    if (e.key !== "Tab") return;
    const within = [...(box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].filter((el) => el.tabIndex >= 0);
    const first = within[0];
    const last = within[within.length - 1];
    if (first === undefined || last === undefined) { e.preventDefault(); return; }
    const at = document.activeElement as HTMLElement | null;
    if (e.shiftKey ? at === first || !within.includes(at!) : at === last || !within.includes(at!)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  };
  // Inline, not in a portal: the frame's fonts and tokens are set on the player that holds it; it is fixed over the whole screen.
  return (
    <div className={styles.overlay} onKeyDown={onKeyDown} onMouseDown={(e) => { if (e.target === e.currentTarget) closeRef.current(); }}>
      <div ref={box} className={styles.dialog} role="dialog" aria-modal="true" aria-labelledby={id}>
        <div className={styles.head}>
          <h2 id={id} className={styles.title}>{title}</h2>
          <button type="button" className={styles.close} aria-label={sm.close} onClick={() => closeRef.current()}>
            <svg aria-hidden="true" focusable="false" viewBox="0 0 256 256" width="18" height="18" fill="currentColor">
              <path d="M205.66,194.34a8,8,0,0,1-11.32,11.32L128,139.31,61.66,205.66a8,8,0,0,1-11.32-11.32L116.69,128,50.34,61.66A8,8,0,0,1,61.66,50.34L128,116.69l66.34-66.35a8,8,0,0,1,11.32,11.32L139.31,128Z" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
