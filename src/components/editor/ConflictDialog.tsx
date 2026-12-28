"use client";

/**
 * F4-EDI-R05: the author's decision when the server's work differs from the
 * text on this device (CONFLICT). A button in the notices opens a modal
 * dialog with the difference (this device's text against the server's) and
 * three choices:
 *
 * 1. "Uzmi verziju s poslužitelja": the local changes leave the work; the
 *    text of this device stays only as a copy on the device.
 * 2. "Zadrži tekst s ovog uređaja": the reviewed version is taken from the server
 *    and this device's text is sent as a NEW commit on it, through the
 *    existing evidence route (`evidence.commit.post`). No new route.
 *
 * 3. "Zadrži obje verzije" (ED-POB-16): the server's version is named as a point
 *    of the work's history (`work.checkpoints.post`), then used as the base. Not
 *    offered once the server said this person cannot name a version of the work.
 *
 * All choices need the server's version, so they are offered only once it
 * was read; a failed read says so honestly and offers another try. Nothing
 * is written while the dialog only shows the difference.
 */
import { Dialog, DiffView } from "@ductura/ui";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

import styles from "./ConflictDialog.module.css";

import { messagesHr } from "@/lib/i18n/messages.hr";

import { CONFLICT_DIALOG_EVENT } from "./save-state/save-state-store";
import { saveStateHr } from "./save-state/save-state-view";
import { OglEntry, OglInfoBox, OglScope, oglStyles } from "./ogl-dialog/parts";
import type { ConflictDetail } from "./conflict-details";
import { outcomeMessage, shownFor, type ConflictChoice, type ConflictOffer, type ReviewedConflict } from "./conflict-resolution";

const t = messagesHr.editor.conflictDialog;

const valueOf = (field: string, value: string) => {
  if (field === "align") {
    if (value === "left" || value === "right" || value === "center" || value === "justify") return t.details[value];
  }
  return value || t.details.empty;
};

/** The differences that the text alone does not show; nothing when there are none. */
export function ConflictDetails({ details }: { details: readonly ConflictDetail[] }) {
  if (details.length === 0) return null;
  return (
    <>
      <h3 className={oglStyles.group}>{t.details.title}</h3>
      {details.some((d) => d.field === "spacing") && <p className={oglStyles.note}>{t.details.key}</p>}
      <ul className={styles.changes} tabIndex={0} aria-label={t.details.title}>
        {details.map(({ block, field, local, server }) => (
          <li key={block + field}>
            <strong>{t.details.block} {block} · {t.details[field]}</strong>
            <p>{t.details.device} · <bdi>{valueOf(field, local)}</bdi></p>
            <p>{t.details.server} · <bdi>{valueOf(field, server)}</bdi></p>
          </li>
        ))}
      </ul>
    </>
  );
}

type Shown = { kind: "loading" } | ReviewedConflict;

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
      if (server === "signed-out") return setShown({ kind: "signed-out" });
      if (!server) return setShown({ kind: "unavailable" });
      const comparison = shownFor(server.doc, offer.local());
      setShown(comparison.kind === "ready" ? { ...comparison, revision: server.revision } : comparison);
    }).catch(() => { if (current) setShown({ kind: "unavailable" }); });
    return () => { current = false; };
  }, [open, attempt, offer]);

  const choose = async (choice: ConflictChoice) => {
    if (working || shown.kind !== "ready") return;
    setWorking(true);
    setError(undefined);
    let outcome: Awaited<ReturnType<ConflictOffer["resolve"]>> = "unavailable";
    try {
      outcome = await offer.resolve(choice, shown.revision);
    } catch {
      outcome = "unavailable";
    }
    setWorking(false);
    if (outcome === "done") setOpen(false);
    // "not-holder" is said in the place of the choice it takes away.
    else if (outcome !== "not-holder") setError(outcomeMessage(outcome, t));
    if ((choice === "mine" || choice === "both") && outcome === "refused") {
      // A newer revision needs a fresh comparison and another explicit choice.
      setShown({ kind: "loading" });
      setAttempt((n) => n + 1);
    }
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
        sheet
        wide
        title={t.title}
        dismissible={!working}
        onClose={() => { if (!working) setOpen(false); }}
      >
        <OglScope />
        <OglInfoBox title={saveStateHr.levels.conflict.title}>{t.intro}</OglInfoBox>
        {shown.kind === "loading" ? <p role="status" className={oglStyles.note}>{t.loading}</p> : null}
        {shown.kind === "unavailable" ? (
          <p role="alert" className={oglStyles.note}>{t.unavailable} <button type="button" className={oglStyles.quiet} onClick={() => setAttempt((n) => n + 1)}>{t.retry}</button></p>
        ) : null}
        {shown.kind === "signed-out" ? (
          <p role="alert" className={oglStyles.note}>{t.signedOutRead} <button type="button" className={oglStyles.quiet} onClick={() => setAttempt((n) => n + 1)}>{t.retry}</button></p>
        ) : null}
        {shown.kind === "ready" ? (
          <>
            <ConflictDetails details={shown.details} />
            {(shown.details.length === 0 || shown.parts.some((part) => part.kind !== "same")) && (
              <>
                <h3 className={oglStyles.group}>{t.diffHeading}</h3>
                <div className={styles.preview}><DiffView parts={shown.parts} /></div>
              </>
            )}
          </>
        ) : null}
        {/* ED-86: the choices stay visible, and cannot be made, until the server's version is read. */}
        {offer.bothOffered && (
          <OglEntry className={`${oglStyles.entry} ${styles.both}`} icon="Columns2" title={t.keepBoth}
            small={t.keepBothHelp} onClick={() => void choose("both")} disabled={working || !ready} />
        )}
        <OglEntry icon="CloudCheck" title={t.takeServer} small={t.takeServerHelp} onClick={() => void choose("server")} disabled={working || !ready} />
        <OglEntry icon="FileText" title={t.keepLocal} small={t.keepLocalHelp} onClick={() => void choose("mine")} disabled={working || !ready} />
        {!offer.bothOffered && <p role="alert" className={oglStyles.note}>{t.notHolder}</p>}
        {working ? <p role="status" className={oglStyles.note}>{t.working}</p> : null}
        {error ? <p role="alert" className={oglStyles.error}>{error}</p> : null}
        {/* The sheet's own "Zatvori" in its head closes the dialog (not while a choice is being made); a second one in the foot would repeat it. */}
      </Dialog>, document.body)}
    </>
  );
}
