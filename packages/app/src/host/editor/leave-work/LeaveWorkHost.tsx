"use client";

// OPORAVAK-SLANJA: mounted beside the open work. Before a page of the app is left, words only the sheet holds are saved
// once more; if the device still lacks them, the student is told and may save again, take them, stay or leave. Closing the tab has
// the browser's own question (LocalDocument).
import { Dialog } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { exportText, useLocalEditorIfAny, useLocalKeepTextIfAny, useLocalLacksTextIfAny, useLocalSignedOutIfAny } from "@/components/editor/LocalDocument";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { OglScope, oglStyles as og } from "../../../../../../src/components/editor/ogl-dialog/parts";
import { holdArrivals, holdLeaving } from "../../leave-work";
import styles from "../../student/submission/editor-dialog/SubmitDialog.module.css";
import { leaveWorkText as t } from "./messages.hr";

type Traverse = Event & {
  readonly navigationType: string;
  readonly destination: { readonly key: string; readonly url: string; readonly sameDocument: boolean };
};
type History = EventTarget & {
  readonly currentEntry?: { readonly key: string } | null;
  readonly traverseTo?: (key: string) => { readonly committed?: Promise<unknown>; readonly finished?: Promise<unknown> } | undefined;
};

export function LeaveWorkHost({ assignmentId }: { readonly assignmentId: string }) {
  const editor = useLocalEditorIfAny();
  const keepText = useLocalKeepTextIfAny();
  const lacksText = useLocalLacksTextIfAny();
  // Once the session has ended the sheet is gone; the question and its export go with it, and every step is free.
  const signedOut = useLocalSignedOutIfAny();
  const [asked, setAsked] = useState(false);
  const [trying, setTrying] = useState<"now" | "failed" | null>(null);
  // The last step asked for; a later one replaces it, and "Ostani" drops it.
  const step = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (keepText === null || lacksText === null || signedOut) return undefined;
    let mounted = true;
    let saving = false;
    const hold = (go: () => void) => {
      if (!lacksText()) return false;
      step.current = go;
      if (saving) return true;
      saving = true;
      void keepText().catch(() => null).then(() => {
        saving = false;
        if (!mounted) return;
        if (lacksText()) { setTrying(null); setAsked(true); }
        else step.current?.();
      });
      return true;
    };
    const work = `/student/radni-prostor/${encodeURIComponent(assignmentId)}`;
    const release = holdLeaving((go, to) => to?.split(/[?#]/, 1)[0] !== work && hold(go));

    // Back and forward inside the app do not unload the page either. Browsers without the Navigation API go as before.
    const history = "navigation" in window ? window.navigation as unknown as History : null;
    // The one step let through; an object, so that an older step that fails does not take back a newer one.
    let passing: { readonly key: string } | null = null;
    // A step the browser does not let a page stop: the address moves, the sheet stays, and the address is brought back.
    let away: { readonly home: string; to: string } | null = null;
    const move = (key: string, failed: () => void = () => undefined) => {
      const moved = history?.traverseTo?.(key);
      // A newer step of the student ends this one; its own events say where the address is.
      for (const end of [moved?.committed, moved?.finished]) end?.catch(failed);
    };
    // A step that did not happen leaves nothing let through: the next one to the same page is asked about again.
    const pass = (key: string) => () => {
      const through = { key };
      passing = through;
      move(key, () => { if (passing === through) passing = null; });
    };
    const traverse = (event: Event) => {
      const { navigationType, destination, cancelable } = event as Traverse;
      if (navigationType !== "traverse" || !destination.sameDocument) return;
      const { key, url } = destination;
      if (passing?.key === key) { passing = null; return; }
      if (away !== null) { if (key !== away.home) away.to = key; return; }
      if (new URL(url).pathname === window.location.pathname) return;
      if (cancelable) { if (hold(pass(key))) event.preventDefault(); return; }
      const home = history?.currentEntry?.key;
      if (home === undefined || !history?.traverseTo || !lacksText()) return;
      // A save already under way must not finish an older step while the address is away.
      step.current = null;
      away = { home, to: key };
    };
    // Heard before the app's router (instrumentation-client.ts), which would otherwise close the sheet.
    const arrive = (event: Event) => {
      if (away === null) return;
      event.stopImmediatePropagation();
      if (history?.currentEntry?.key !== away.home) { move(away.home); return; }
      const go = pass(away.to);
      away = null;
      if (!hold(go)) go();
    };
    history?.addEventListener("navigate", traverse);
    const releaseArrivals = holdArrivals(arrive);
    return () => {
      mounted = false;
      step.current = null;
      release();
      history?.removeEventListener("navigate", traverse);
      releaseArrivals();
    };
  }, [assignmentId, keepText, lacksText, signedOut]);

  if (!asked || signedOut) return null;
  const stay = () => { step.current = null; setAsked(false); };
  const leave = () => { const go = step.current; stay(); go?.(); };
  // Once the device has the words there is nothing to ask, and the step goes on.
  const again = () => {
    if (keepText === null || lacksText === null || trying === "now") return;
    setTrying("now");
    void keepText().catch(() => null).then(() => {
      setTrying(lacksText() ? "failed" : null);
      if (step.current !== null && !lacksText()) leave();
    });
  };
  return (
    <Dialog open sheet title={t.title} onClose={stay}>
      <OglScope />
      <div className={styles.stack} data-leave-work>
        <div className={styles.infoBox}>
          <p>{t.unsaved}</p>
          <div className={styles.choices}>
            <button type="button" className={og.entry} aria-disabled={trying === "now"} onClick={again}><span><b>{t.again}</b></span></button>
            {editor !== null && (
              <button type="button" className={og.entry} onClick={() => { if (!editor.isDestroyed) exportText(editor); }}><span><b>{messagesHr.editor.exportText}</b></span></button>
            )}
          </div>
          <p role="status">{trying === "now" ? t.saving : trying === "failed" ? t.againFailed : null}</p>
        </div>
        <div className={og.foot}>
          <button type="button" className={og.quiet} onClick={leave}>{t.leave}</button>
          <button type="button" className={og.primary} onClick={stay}>{t.stay}</button>
        </div>
      </div>
    </Dialog>
  );
}
