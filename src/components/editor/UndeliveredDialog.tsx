"use client";

/**
 * OPORAVAK-SLANJA: the author's decision while the server takes no more changes of this device's text
 * (`EvidenceSnapshot.undelivered`). The dialog shows the text of this device with what only it holds marked, and two
 * choices; both are held to the server's version that was read for this dialog:
 *
 * 1. "Zadrži moj tekst": the text goes out as a new version, with the mark that some steps were not received.
 * 2. "Uzmi verziju s poslužitelja": the work goes on from the server's version, the text stays as a copy on the device.
 *
 * Nothing is written while the dialog only shows the difference.
 */
import { Dialog, DiffView } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { messagesHr } from "@/lib/i18n/messages.hr";

import { ConflictDetails } from "./ConflictDialog";
import { outcomeMessage, undeliveredShown, type UndeliveredChoice, type UndeliveredOffer, type UndeliveredShown } from "./conflict-resolution";
import { OglEntry, OglInfoBox, OglScope, oglStyles } from "./ogl-dialog/parts";
import { CONFLICT_DIALOG_EVENT } from "./save-state/save-state-store";
import styles from "./UndeliveredDialog.module.css";

const shared = messagesHr.editor.conflictDialog;
const t = messagesHr.editor.undeliveredDialog;

export function UndeliveredDialog({ offer }: { offer: UndeliveredOffer }) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState<UndeliveredShown | { kind: "loading" }>({ kind: "loading" });
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  // The sheet makes a new offer at every render; the dialog reads the server only when it is asked to.
  const offerRef = useRef(offer);
  useEffect(() => { offerRef.current = offer; });
  const busy = useRef(false);
  const reading = useRef(0);
  /** The button of a choice that was not applied. */
  const chosen = useRef<HTMLButtonElement | null>(null);

  const read = useCallback(async () => {
    const mine = (reading.current += 1);
    setShown({ kind: "loading" });
    const next = await offerRef.current.serverVersion()
      .then((server) => undeliveredShown(server, offerRef.current.local()), (): UndeliveredShown => ({ kind: "unavailable" }));
    if (mine === reading.current) setShown(next);
  }, []);
  const show = useCallback(() => { chosen.current = null; setError(undefined); setOpen(true); void read(); }, [read]);

  useEffect(() => {
    const asked = (event: Event) => { event.preventDefault(); show(); };
    document.addEventListener(CONFLICT_DIALOG_EVENT, asked);
    return () => document.removeEventListener(CONFLICT_DIALOG_EVENT, asked);
  }, [show]);

  const choose = async (choice: UndeliveredChoice, button: HTMLButtonElement) => {
    if (busy.current || shown.kind !== "ready") return;
    chosen.current = button;
    busy.current = true;
    setWorking(true);
    setError(undefined);
    const outcome = await offerRef.current.resolve(choice, shown.revision).catch(() => "unavailable" as const);
    busy.current = false;
    setWorking(false);
    if (outcome === "done") { setOpen(false); return; }
    setError(outcomeMessage(outcome, shared));
    // The server may hold another version by now: the next choice is about what is shown then.
    void read();
  };

  const failed = shown.kind === "unavailable" ? shared.unavailable : shown.kind === "signed-out" ? shared.signedOutRead : null;
  const closed = working || shown.kind !== "ready";
  // The buttons are closed while the choice is under way, which drops the focus: it goes back once they open again.
  useEffect(() => {
    if (closed) return;
    chosen.current?.focus();
    chosen.current = null;
  }, [closed]);
  return (
    <>
      <button type="button" className="btn editor-conflict" onClick={show}>{shared.open}</button>
      {open && createPortal(<Dialog open sheet wide title={t.title} dismissible={!working} onClose={() => { if (!working) setOpen(false); }}>
        <OglScope />
        <OglInfoBox title={t.introTitle}>{t.intro}</OglInfoBox>
        {shown.kind === "loading" ? <p role="status" className={oglStyles.note}>{shared.loading}</p> : null}
        {failed ? (
          <p role="alert" className={oglStyles.note}>{failed} <button type="button" className={oglStyles.quiet} onClick={() => void read()}>{shared.retry}</button></p>
        ) : null}
        {shown.kind === "ready" ? (
          <>
            <ConflictDetails details={shown.details} />
            {shown.details.length === 0 || shown.parts.some((part) => part.kind !== "same") ? (
              <>
                <h3 className={oglStyles.group}>{t.diffHeading}</h3>
                <div className={styles.text} data-both={shown.parts.some((part) => part.kind === "removed") || undefined}><DiffView parts={shown.parts} /></div>
              </>
            ) : null}
          </>
        ) : null}
        <div className={styles.choices}>
          <OglEntry title={t.keepMine} small={t.keepMineHelp} onClick={(event) => void choose("mine", event.currentTarget)} disabled={closed} />
          <OglEntry title={t.takeServer} small={t.takeServerHelp} onClick={(event) => void choose("server", event.currentTarget)} disabled={closed} />
        </div>
        {working ? <p role="status" className={oglStyles.note}>{shared.working}</p> : null}
        {error ? <p role="alert" className={oglStyles.error}>{error}</p> : null}
      </Dialog>, document.body)}
    </>
  );
}
