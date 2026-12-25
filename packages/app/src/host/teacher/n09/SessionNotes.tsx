"use client";

// R-52 and R-84: what the student says of a session, in the list of sessions. The host of a replay reads the notes once and the
// list shows them; only the student whose work it is can write. A failed read is said, and the replay stays whole without it.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import type { ReplaySession } from "@/client/replay";
import {
  nextNote, nextPhase, noteText, PHASES, phaseIn, phaseOf, sessionNotes, trailsIn, type NoteInput, type NoteRow, type NoteSendOutcome, type NotesOutcome, type Phase, type SessionNotesPort,
} from "@/client/session-notes";

import { sessionDate } from "./model";
import { Choice, ReplayDialog } from "./ReplayDialog";
import { sessionNotesMessages as t } from "./session-notes.messages.hr";
import panel from "./Panel.module.css";

type Value = { rows: readonly NoteRow[] | null; failed: boolean; own: boolean; sessions: readonly ReplaySession[]; read: () => Promise<NotesOutcome>; send: (input: NoteInput) => Promise<NoteSendOutcome> };
const Notes = createContext<Value | null>(null);

export function SessionNotes({ documentId, sessions, own = false, port = sessionNotes, children }: {
  documentId: string; sessions: readonly ReplaySession[]; /** The reader is the student whose work it is. */ own?: boolean; port?: SessionNotesPort; children: ReactNode;
}) {
  const [state, setState] = useState<{ of: string; rows: readonly NoteRow[] | null; failed: boolean }>({ of: documentId, rows: null, failed: false });
  const work = useRef(documentId);
  work.current = documentId;
  const read = useCallback(async () => {
    const outcome = await port.list(documentId);
    // An answer about a work that is no longer open is never shown beside another.
    if (work.current === documentId) setState((now) => (outcome.kind === "ok" ? { of: documentId, rows: outcome.rows, failed: false } : { of: documentId, rows: now.of === documentId ? now.rows : null, failed: true }));
    return outcome;
  }, [port, documentId]);
  useEffect(() => { void read(); }, [read]);
  const value = useMemo<Value>(() => ({
    rows: state.of === documentId ? state.rows : null, failed: state.of === documentId && state.failed, own, sessions, read, send: (input) => port.send(documentId, input),
  }), [state, documentId, own, sessions, read, port]);
  return <Notes.Provider value={value}>{children}</Notes.Provider>;
}

/** Said once, over the list. */
export function SessionNotesState() {
  return useContext(Notes)?.failed === true ? <p role="status" className={panel.lead}>{t.loadError}</p> : null;
}

/** Under one session: the student's words, named as theirs, and for the student the way to write them. */
export function SessionNote({ session }: { session: number }) {
  const notes = useContext(Notes);
  const [open, setOpen] = useState(false);
  const part = notes?.sessions.find((s) => s.number === session);
  if (notes === null || notes.rows === null || part === undefined) return null;
  const said = trailsIn(notes.rows, "note", part);
  const chosen = trailsIn(notes.rows, "phase", part);
  const phase = phaseOf(chosen.at(-1)?.head);
  const earlier = [...said, ...chosen].flatMap((trail) => trail.earlier).sort((a, b) => (a.at < b.at ? 1 : -1));
  // A phase taken back still leaves its trail to read.
  if (!notes.own && said.length === 0 && phase === null && earlier.length === 0) return null;
  const action = said.length === 0 && phase === null ? t.add : t.edit;
  return (
    <div className={panel.said} data-session-note="">
      {(said.length > 0 || phase !== null || earlier.length > 0) && <p className={panel.by}>{t.by}{phase !== null && <>: <strong>{t.phases[phase]}</strong></>}</p>}
      {said.map(({ head }) => <p key={head.id}>{head.text} <small>{t.written(sessionDate(head.at))}</small></p>)}
      {earlier.length > 0 && <details><summary>{t.earlier(earlier.length)}</summary>{earlier.map((row) => <p key={row.id}>{row.text} <small>{t.written(sessionDate(row.at))}</small></p>)}</details>}
      {notes.own && <button type="button" className={panel.small} aria-label={t.actionOf(action, session)} onClick={() => setOpen(true)}>{action}</button>}
      {open && <NoteDialog notes={notes} part={part} onClose={() => setOpen(false)} />}
    </div>
  );
}

function NoteDialog({ notes, part, onClose }: { notes: Value; part: ReplaySession; onClose: () => void }) {
  const rows = notes.rows ?? [];
  const had = trailsIn(rows, "note", part).at(-1)?.head.text ?? "";
  const hadPhase = phaseIn(rows, part);
  const [typed, setTyped] = useState(had);
  const [phase, setPhase] = useState<Phase | null>(hadPhase);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const save = async () => {
    const blank = typed.trim() === "";
    const text = noteText(typed);
    if (blank && had !== "") { setError(t.keep); return; }
    if (!blank && text === null) { setError(t.tooLong); return; }
    if (blank && phase === hadPhase) { setError(t.empty); return; }
    setBusy(true);
    setError(null);
    // Read first: an earlier send whose answer was lost, or another tab, may already have written this.
    const fresh = await notes.read();
    let failed: Exclude<NoteSendOutcome["kind"], "ok"> | null = fresh.kind === "ok" ? null : fresh.kind;
    if (fresh.kind === "ok") {
      const now = trailsIn(fresh.rows, "note", part).at(-1)?.head.text ?? "";
      const sends = [
        ...(text !== null && text !== had && text !== now ? [{ input: nextNote(fresh.rows, part, text), stale: now !== had }] : []),
        ...(phase !== hadPhase && phase !== phaseIn(fresh.rows, part) ? [{ input: nextPhase(fresh.rows, part, phase), stale: phaseIn(fresh.rows, part) !== hadPhase }] : []),
      ];
      // Never over words the student has not seen.
      if (sends.some((s) => s.stale)) failed = "changed";
      else for (const { input } of sends) {
        const outcome = await notes.send(input);
        if (outcome.kind !== "ok") { failed = outcome.kind; break; }
      }
      if (sends.length > 0) await notes.read();
    }
    setBusy(false);
    if (failed === null) onClose();
    else setError(t.failed[failed]);
  };
  return (
    <ReplayDialog title={t.title(part.number)} onClose={onClose} initialFocus={field}>
      <div className="biljeska">
        <label htmlFor="rp-note">{t.field}</label>
        <textarea ref={field} id="rp-note" rows={4} value={typed} readOnly={busy} aria-invalid={error !== null} aria-describedby={error === null ? "rp-note-hint" : "rp-note-error rp-note-hint"} onChange={(e) => setTyped(e.currentTarget.value)} />
        <p id="rp-note-error" role="alert">{error}</p>
        <Choice label={t.phase} value={phase ?? "none"} options={[["none", t.noPhase], ...PHASES.map((p) => [p, t.phases[p]] as const)]} onPick={(p) => { if (!busy) setPhase(p === "none" ? null : p); }} />
        <p id="rp-note-hint">{t.hint}</p>
        <div className="izb"><button type="button" data-save="" aria-disabled={busy} onClick={() => { if (!busy) void save(); }}>{busy ? t.saving : t.save}</button><button type="button" onClick={onClose}>{t.cancel}</button></div>
      </div>
    </ReplayDialog>
  );
}
