"use client";

// MEN-R14 (MEN-38): "Radne bilješke" of one mentorship on N-16, visible only to the mentor (the server
// answers the mentor alone). It reads on its own: a failure says "unavailable" with a retry, never "none",
// and never hides the rest of the page. A note is added once and not edited; after the server's 201 the list
// is read again, so what is shown is what the server holds.
import { Button, TextArea } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState } from "react";

import { formatDateHr } from "@/lib/i18n/hr";
import { mentorNotesText as t } from "./messages.hr";
import styles from "./MentorshipsPage.module.css";
import { addNote, NOTE_MAX, readNotes, type NotesCall, type NotesRead, type NoteOutcome } from "./notes-port";

const said: Record<Exclude<NoteOutcome, "saved" | "signedOut">, string> = {
  invalid: t.invalid, forbidden: t.forbidden, notFound: t.notFound, unknown: t.unknown,
};

export function MentorNotes({ mentorshipId, name, call, onSignedOut }:
  { mentorshipId: string; name: string; call: () => NotesCall; onSignedOut?: () => void }) {
  const [read, setRead] = useState<NotesRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [ok, setOk] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    let live = true;
    setRead(null);
    void readNotes(call(), mentorshipId).then((next) => {
      if (!live) return;
      setRead(next);
      if (next.kind === "signedOut") onSignedOut?.();
    });
    return () => { live = false; };
    // `call` is stable per mount; the attempt is what reads again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mentorshipId, attempt]);

  const save = useCallback(async () => {
    if (inFlight.current) return;
    setOk(false);
    if (text.trim() === "") { setError(t.needed); return; }
    if ([...text].length > NOTE_MAX) { setError(t.tooLong); return; }
    inFlight.current = true;
    setBusy(true);
    setError(undefined);
    const result = await addNote(call(), mentorshipId, text);
    inFlight.current = false;
    setBusy(false);
    if (result.outcome === "signedOut") { onSignedOut?.(); return; }
    if (result.outcome !== "saved") { setError(said[result.outcome]); return; }
    setText("");
    setOk(true);
    setAttempt((n) => n + 1);
  }, [text, call, mentorshipId, onSignedOut]);

  const retry = <Button tone="quiet" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button>;
  return (
    <div data-testid="mentor-notes" data-state={read === null ? "loading" : read.kind}>
      {/* Daniel 18. 12.: the notes fold into a quiet <details>; a failed read stays visible beside it. */}
      <details className={styles.fold} open={read !== null && read.kind !== "ready" ? true : undefined}>
        <summary>{t.title(name)}</summary>
        <div className={styles.foldBody} aria-busy={read === null || undefined}>
          {read === null ? <p role="status" className={styles.quiet}>{t.loading}</p> : null}
          {read?.kind === "unavailable" || read?.kind === "notFound" || read?.kind === "signedOut"
            ? <p role="alert" className={styles.quiet}>{read.kind === "unavailable" ? t.unavailable : read.kind === "notFound" ? t.notFound : t.signedOut}</p>
            : null}
          <p className={styles.quiet}>{t.lead}</p>
          {read?.kind === "ready" && (read.notes.length === 0 ? <p className={styles.quiet}>{t.empty}</p> : (
            <ul className={styles.notes}>{read.notes.map((n) => (
              <li key={n.id}><span className={styles.when}>{formatDateHr(n.createdAt)}</span><br />
                <span>{n.body.split("\n").map((line, i) => <span key={i}>{i > 0 && <br />}{line}</span>)}</span></li>
            ))}</ul>
          ))}
          {read?.kind === "ready" && (
            <>
              {ok && <p role="status" className={styles.quiet}>{t.saved}</p>}
              <div className={styles.noteForm}>
                <TextArea className={styles.noteArea} rows={3} label={t.field} hint={t.hint} value={text} error={error} disabled={busy}
                  onChange={(event) => { setText(event.currentTarget.value); setError(undefined); setOk(false); }} />
                <Button busy={busy} disabled={busy} onClick={() => void save()}>{busy ? t.saving : t.add}</Button>
              </div>
              {error === t.unknown && <p><Button tone="quiet" disabled={busy} onClick={() => setAttempt((n) => n + 1)}>{t.refresh}</Button></p>}
            </>
          )}
        </div>
      </details>
      {read?.kind === "unavailable" && <p>{retry}</p>}
    </div>
  );
}
