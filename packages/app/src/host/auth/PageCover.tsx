"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";

import css from "./PageCover.module.css";
import type { DemandedGate, SecondFactorPort } from "./second-factor";
import { SecondFactorScreen } from "./SecondFactorGate";
import { useSecondFactorWords } from "./words";

const KEYS = ["keydown", "keypress", "keyup"] as const;

/**
 * ARH-W1: the page of the signed-in person and, when the session needs its second factor, the confirmation.
 * Before the page was ever shown the confirmation stands alone. A page in use stays mounted under it, hidden
 * and inert, because an unsent comment or a half-filled form lives only there; it comes back as it was, with
 * the focus where it was. Its requests wait meanwhile (second-factor-signal.ts).
 *
 * The cover is a modal <dialog>: only the browser's top layer stands above a page's own open dialog.
 */
export function PageCover({ gate, shown, checking, recheck, port, children }: {
  gate: DemandedGate;
  shown: boolean;
  checking: boolean;
  recheck: () => void;
  port?: SecondFactorPort;
  children: ReactNode;
}) {
  const covered = gate !== "pass";
  // Read on every page, so English words are already here when the confirmation is asked for.
  const t = useSecondFactorWords()?.auth;
  const worded = t !== undefined;
  const cover = useRef<HTMLDialogElement>(null);
  const before = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    if (!shown) return;
    const dialog = cover.current;
    if (!covered || dialog === null) {
      // The page is back: the focus returns to where the refusal found it.
      const back = before.current;
      before.current = null;
      if (back?.isConnected) back.focus({ preventScroll: true });
      return;
    }
    if (dialog.open) return;
    before.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
    dialog.querySelector("main")?.focus();
  }, [covered, shown, worded]);

  useEffect(() => {
    const dialog = cover.current;
    if (!covered || !shown || dialog === null) return;
    // Shortcuts of the page listen on the document and must not work through the cover. Tab still wraps in a dialog,
    // and what the browser itself does with a key (typing, Enter, Escape) does not depend on these listeners.
    const guard = (event: Event) => {
      if ((event as KeyboardEvent).key !== "Tab") event.stopImmediatePropagation();
    };
    for (const name of KEYS) window.addEventListener(name, guard, true);
    // A dialog the page opens meanwhile would come on top: the cover is raised above it again.
    const raise = new MutationObserver((changes) => {
      const opened = changes.some(({ target }) => target instanceof HTMLDialogElement && target.open && !dialog.contains(target));
      if (!opened || !dialog.isConnected) return;
      const focus = document.activeElement;
      dialog.close();
      dialog.showModal();
      const inside = focus instanceof HTMLElement && dialog.contains(focus) ? focus : dialog.querySelector("main");
      inside?.focus();
    });
    raise.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["open"] });
    return () => {
      for (const name of KEYS) window.removeEventListener(name, guard, true);
      raise.disconnect();
    };
  }, [covered, shown, worded]);

  if (covered && !shown) return <SecondFactorScreen gate={gate} checking={checking} recheck={recheck} port={port} />;
  return (
    <>
      <div className={css.page} hidden={covered} inert={covered}>{children}</div>
      {covered && t !== undefined && (
        <dialog ref={cover} className={css.cover} aria-label={t.gate.title}
          onCancel={(event) => { if (event.target === event.currentTarget) event.preventDefault(); }}
          // A browser may close a dialog on a second Escape whatever `cancel` says.
          onClose={(event) => { if (event.target === event.currentTarget && !event.currentTarget.open) event.currentTarget.showModal(); }}>
          <SecondFactorScreen gate={gate} checking={checking} recheck={recheck} port={port} covers />
        </dialog>
      )}
    </>
  );
}
