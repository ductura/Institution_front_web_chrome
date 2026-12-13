"use client";

import { Button, Dialog, TextArea } from "@ductura/ui";
import { useEffect, useState } from "react";

import { cardsKey, LIMITS, loadSelfNote, saveSelfNote } from "../assist/work-notes.ts";
import { announceDeviceChange, useDeviceChange } from "../left/use-left.ts";
import { statusHostHr } from "./messages.hr.ts";

const t = statusHostHr.selfNote;
const OPEN_SELF_NOTE = "ductura:open-self-note";

export function requestSelfNote(workId: string) {
  document.dispatchEvent(new CustomEvent(OPEN_SELF_NOTE, { detail: workId }));
}

function noteStorage(): Storage | null {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

/**
 * S1 (prototype features.js noteSelf): "Poruka sebi" at the right edge of the status bar. It reads and writes the
 * message the Resume card already shows (work-notes selfNote under cardsKey, this device only), and tells the card
 * through announceDeviceChange, so both always show the same one message.
 */
export function SelfNoteStatus({ workId }: { workId: string }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(() => loadSelfNote(noteStorage(), workId));
  const [text, setText] = useState("");
  const [said, setSaid] = useState("");
  useDeviceChange(cardsKey(workId), () => setNote(loadSelfNote(noteStorage(), workId)));
  const openNote = () => { setText(loadSelfNote(noteStorage(), workId)); setSaid(""); setOpen(true); };
  useEffect(() => {
    const listener = (event: Event) => { if ((event as CustomEvent<unknown>).detail === workId) openNote(); };
    document.addEventListener(OPEN_SELF_NOTE, listener);
    return () => document.removeEventListener(OPEN_SELF_NOTE, listener);
  }, [workId]);
  const keep = (value: string, done: string) => {
    if (saveSelfNote(noteStorage(), workId, value)) {
      announceDeviceChange(cardsKey(workId));
      setNote(loadSelfNote(noteStorage(), workId));
      setSaid(done);
    } else setSaid(t.notKept);
  };
  const close = () => { setOpen(false); setSaid(""); };
  const actions = <>
    <Button tone="quiet" onClick={close}>{t.close}</Button>
    {note !== "" && <Button tone="quiet" onClick={() => { keep("", t.removed); setText(""); }}>{t.remove}</Button>}
    <Button onClick={() => { if (text.trim() === "") setSaid(t.empty); else keep(text.trim(), t.saved); }}>{t.save}</Button>
  </>;
  return <>
    <button type="button" data-testid="self-note-open" data-status-act="note" title={t.openHint} aria-haspopup="dialog"
      onClick={openNote}>{t.open}</button>
    <Dialog open={open} title={t.open} actions={actions} onClose={close}>
      <p>{t.lead}</p>
      <TextArea label={t.label} placeholder={t.placeholder} value={text} maxLength={LIMITS.note} rows={3} hint={t.where}
        onChange={(event) => setText(event.target.value)} />
      <p role="status" data-testid="self-note-said">{said}</p>
    </Dialog>
  </>;
}
