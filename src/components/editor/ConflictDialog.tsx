"use client";

/**
 * F4-EDI-R05: the author's decision when the server's work differs from the
 * text on this device (CONFLICT). A button in the notices opens a modal
 * dialog with the difference (this device's text against the server's) and
 * two choices:
 *
 * 1. "Uzmi verziju s poslužitelja": the local changes leave the work; the
 *    text of this device stays only as a copy on the device.
 * 2. "Zadrži tekst s ovog uređaja": a fresh version is taken from the server
 *    and this device's text is sent as a NEW commit on it, through the
 *    existing evidence route (`evidence.commit.post`). No new route.
 *
 * Both choices need the server's version, so they are offered only once it
 * was read; a failed read says so honestly and offers another try. Nothing
 * is written while the dialog only shows the difference.
 */
import { Button, Dialog, DiffView } from "@ductura/ui";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import styles from "./ConflictDialog.module.css";

import { messagesHr } from "@/lib/i18n/messages.hr";

import { CONFLICT_DIALOG_EVENT } from "./save-state/save-state-store";
import { saveStateHr } from "./save-state/save-state-view";
import { OglInfoBox, OglScope } from "./ogl-dialog/parts";
import { outcomeMessage, shownFor, type ConflictChoice, type ConflictOffer, type ConflictShown } from "./conflict-resolution";

const t = messagesHr.editor.conflictDialog;

type Shown = { kind: "loading" } | ConflictShown;

export function ConflictDialog({ offer }: { offer: ConflictOffer }) {
  const [open, setOpen] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [shown, setShown] = useState<Shown>({ kind: "loading" });
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  // ED-OGL-6 §12: the top bar's "Spremanje" leads here on a conflict; opening only shows the difference, as the button does.
  useEffect(() => {
    const asked = (event: Event) => { event.preventDefault(); setError(undefined); setOpen(true); };
    document.addEventListener(CONFLICT_DIALOG_EVENT, asked);
    return () => document.removeEventListener(CONFLICT_DIALOG_EVENT, asked);
  }, []);

  useEffect(() => {
    if (!open) return;
    let current = true;
    setShown({ kind: "loading" });
    void offer.serverVersion().then((server) => {
      if (!current) return;
      setShown(shownFor(server, offer.local()));
    }).catch(() => { if (current) setShown({ kind: "unavailable" }); });
    return () => { current = false; };
  }, [open, attempt, offer]);

  const choose = async (choice: ConflictChoice) => {
    setWorking(true);
    setError(undefined);
    let outcome: Awaited<ReturnType<ConflictOffer["resolve"]>> = "unavailable";
    try {
      outcome = await offer.resolve(choice);
    } catch {
      outcome = "unavailable";
    }
    setWorking(false);
    if (outcome === "done") setOpen(false);
    else setError(outcomeMessage(outcome, t));
  };

  const ready = shown.kind === "ready";
  return (
    <>
      <button type="button" className="btn editor-conflict" onClick={() => { setError(undefined); setOpen(true); }}>
        {t.open}
      </button>
      {/* Use the workspace's ink and surface together, independent of the sheet theme. */}
      {/* ED-OGL-6 §12, styling only: the sample editor's `saveState` infoBox and `.preview`; behaviour unchanged. */}
      {open && createPortal(<Dialog
        open
        title={t.title}
        dismissible={!working}
        onClose={() => setOpen(false)}
        error={error}
        actions={(
          <>
            <Button onClick={() => void choose("server")} disabled={!ready || working}>{t.takeServer}</Button>
            <Button onClick={() => void choose("mine")} disabled={!ready || working}>{t.keepLocal}</Button>
            <Button onClick={() => setOpen(false)} disabled={working}>{t.cancel}</Button>
          </>
        )}
      >
        <OglScope />
        <OglInfoBox title={saveStateHr.levels.conflict.title}>{t.intro}</OglInfoBox>
        {shown.kind === "loading" ? <p role="status">{t.loading}</p> : null}
        {shown.kind === "unavailable" ? (
          <p role="alert">{t.unavailable} <Button onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button></p>
        ) : null}
        {shown.kind === "signed-out" ? (
          <p role="alert">{t.signedOutRead} <Button onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button></p>
        ) : null}
        {shown.kind === "ready" ? (
          <>
            <p className={styles.heading}>{t.diffHeading}</p>
            <div className={styles.preview}><DiffView parts={shown.parts} /></div>
            <p>{t.takeServerHelp}</p>
            <p>{t.keepLocalHelp}</p>
          </>
        ) : null}
        {working ? <p role="status">{t.working}</p> : null}
      </Dialog>, document.body)}
    </>
  );
}
