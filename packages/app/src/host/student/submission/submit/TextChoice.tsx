"use client";

// OPORAVAK-SLANJA: "Koji tekst predajete?", in the editor's dialog and on step 4 alike; what a choice does is useSubmit's.
import { Dialog, StepSpinner } from "@ductura/ui";
import { useEffect, useRef } from "react";
import { OglScope, oglStyles as og } from "../../../../../../../src/components/editor/ogl-dialog/parts";
import styles from "../editor-dialog/SubmitDialog.module.css";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { submitText } from "./messages.hr";
import { fill, thousands } from "./model";
import type { TextAsked } from "./use-submit";

const t = submitText.device;

export function TextChoice({ asked, busy, sendingMine, onChoose, onBack, onClose }: {
  readonly asked: TextAsked;
  readonly busy: boolean;
  readonly sendingMine: boolean;
  readonly onChoose: (choice: "mine" | "server") => void;
  readonly onBack: () => void;
  readonly onClose: () => void;
}) {
  // The buttons are closed while the choice is under way, which drops the focus: a choice that was not applied gets it back.
  const chosen = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (busy) return;
    chosen.current?.focus();
    chosen.current = null;
  }, [busy]);
  return (
    <Dialog open sheet title={t.title} onClose={onClose} dismissible={!busy}>
      <OglScope />
      <div className={styles.stack} data-submit-stage="text">
        <div className={styles.infoBox}><b>{t.introTitle}</b><p>{t.intro}</p></div>
        <div className={styles.choices}>
          {([
            ["mine", t.mine, fill(t.mineHelp, { n: asked.revision + 1, words: thousands(asked.mine) })],
            ["server", fill(t.server, { n: asked.revision }), fill(t.serverHelp, { words: thousands(asked.words) })],
          ] as const).map(([choice, title, help]) => (
            <button key={choice} type="button" className={og.entry} disabled={busy} onClick={(event) => { chosen.current = event.currentTarget; onChoose(choice); }}>
              <span><b>{title}</b><small className={styles.sub}>{help}</small></span>
            </button>
          ))}
        </div>
        {sendingMine && <p className={og.note} role="status"><StepSpinner /> {submitText.newer.sendingLatest}</p>}
        {asked.error !== undefined && !busy && <p className={og.error} role="alert">{asked.error}</p>}
        <div className={og.foot}>
          <button type="button" className={og.quiet} disabled={busy} onClick={onBack}>{submitText.back}</button>
        </div>
      </div>
    </Dialog>
  );
}

/** The device could not be read: which version goes, above the confirmation's own words. */
export function UnknownText({ revision }: { readonly revision: number }) {
  return <div className={styles.infoBox}><b>{fill(t.unknownTitle, { n: revision })}</b><p>{t.unknown}</p></div>;
}

/** Only the open sheet holds the last words: which version goes, and the way to keep them. */
export function UnkeptText({ revision, onExport }: { readonly revision: number; readonly onExport: (() => void) | undefined }) {
  return (
    <div className={styles.infoBox}>
      <b>{fill(t.unknownTitle, { n: revision })}</b>
      <p>{t.unkept}</p>
      {onExport !== undefined && (
        <div className={styles.choices}><button type="button" className={og.entry} onClick={onExport}><span><b>{messagesHr.editor.exportText}</b></span></button></div>
      )}
    </div>
  );
}
