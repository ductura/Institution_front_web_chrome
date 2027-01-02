"use client";

// R-52 and R-84: what the student says of a session. Only the student whose work it is can write.
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";

import type { ReplaySession } from "@/client/replay";
import {
  nextNote, nextPhase, noteText, PHASES, phaseOf, sessionNotes, trailsIn, type NoteInput, type NoteRow, type NoteSendOutcome, type NotesOutcome, type Phase, type SessionNotesPort,
} from "@/client/session-notes";

import { phaseRanges, type PhaseRange } from "@/client/session-phases";
import { PhaseSummary, VerifiedPhaseActivity } from "./SessionPhases";
import { sessionDate } from "./model";
import { Choice, CloseButton, ReplayDialog } from "./ReplayDialog";
import { sessionNotesMessages as t } from "./session-notes.messages.hr";
import panel from "./Panel.module.css";

type Value = {
  rows: readonly NoteRow[] | null; failed: boolean; own: boolean; closed: boolean;
  sessions: readonly ReplaySession[]; ranges: readonly PhaseRange[];
  read: () => Promise<NotesOutcome>; send: (input: NoteInput) => Promise<NoteSendOutcome>;
};
const Notes = createContext<Value | null>(null);
const mounted = () => true;

export function SessionNotes({ documentId, sessions, own = false, closed = false, current = mounted, onConflict, port = sessionNotes, children }: {
  documentId: string; sessions: readonly ReplaySession[]; own?: boolean; closed?: boolean; current?: () => boolean;
  onConflict?: () => void; port?: SessionNotesPort; children: ReactNode;
}) {
  const [state, setState] = useState<{ of: string; rows: readonly NoteRow[] | null; failed: boolean }>({ of: documentId, rows: null, failed: false });
  const activity = useContext(VerifiedPhaseActivity);
  const scope = useMemo(() => ({ documentId, current, port, sessions }), [documentId, current, port, sessions]);
  const active = useRef<typeof scope | null>(null);
  const ticket = useRef(0);
  const latestActivity = useRef(activity);
  latestActivity.current = activity;
  const editable = useRef(false);
  editable.current = own && !closed;
  const read = useCallback(async (): Promise<NotesOutcome> => {
    if (active.current !== scope || !current()) return { kind: "forbidden" };
    const number = ++ticket.current;
    const outcome = await port.list(documentId);
    if (active.current !== scope || number !== ticket.current || !current()) return { kind: "forbidden" };
    setState(now => outcome.kind === "ok" ? { of: documentId, rows: outcome.rows, failed: false }
      : { of: documentId, rows: now.of === documentId && outcome.kind === "unavailable" ? now.rows : null, failed: true });
    return outcome;
  }, [scope, current, documentId, port]);
  useEffect(() => {
    active.current = scope;
    void read();
    return () => { active.current = null; };
  }, [scope, read]);
  const rows = state.of === documentId && current() ? state.rows : null;
  const ranges = useMemo(() => phaseRanges(sessions, rows ?? [], activity), [sessions, rows, activity]);
  const value: Value = {
    rows, failed: state.of === documentId && state.failed, own: own && !closed, closed, sessions, ranges, read,
    send: async input => {
      if (active.current !== scope || !editable.current || !current()) return { kind: "forbidden" };
      if (latestActivity.current !== activity) return { kind: "changed" };
      const result = await port.send(documentId, input);
      if (active.current === scope && current()) {
        if (result.kind === "changed") onConflict?.();
        if (result.kind === "signedOut" || result.kind === "forbidden") {
          ++ticket.current;
          setState({ of: documentId, rows: null, failed: true });
        }
      }
      return result;
    },
  };
  return <Notes.Provider value={value}>{children}</Notes.Provider>;
}

/** The read failure appears with the note and can be retried there. */
export function SessionNotesState() {
  const notes = useContext(Notes);
  const [retrying, setRetrying] = useState(false);
  if (!notes?.failed) return null;
  const retry = async () => {
    setRetrying(true);
    await notes.read();
    setRetrying(false);
  };
  return (
    <div className={panel.said}>
      <p role="status">{t.loadError}</p>
      <button type="button" className="btn secondary" disabled={retrying} onClick={() => void retry()}>{t.retry}</button>
    </div>
  );
}

/** The student's words about one session, and for the student the way to write them. */
export function SessionNote({ session }: { session: number }) {
  const notes = useContext(Notes);
  const activity = useContext(VerifiedPhaseActivity);
  const [open, setOpen] = useState(false);
  const part = notes?.sessions.find((s) => s.number === session);
  if (notes === null || part === undefined) return null;
  if (notes.rows === null) return notes.failed ? null : <p role="status" className={panel.noteStatus}>{t.loading}</p>;
  const said = trailsIn(notes.rows, "note", part);
  const chosen = trailsIn(notes.rows, "phase", part);
  const ranges = notes.ranges.filter(r => r.session === session);
  const action = said.length === 0 && chosen.length === 0 ? t.add : t.edit;
  return (
    <div className={panel.said} data-session-note="">
      <p className={panel.by}>{said.length || chosen.length ? t.by : t.noNote}</p>
      {said.map(trail => <Statement key={trail.head.id} {...trail} />)}
      {ranges.map(range => {
        const trails = trailsIn(notes.rows!, "phase", range);
        return <div key={range.firstIndex} data-phase-range="">
          <p>{t.phase}{", "}{t.range(range.firstIndex, range.lastIndex)}{range.activeMinutes !== undefined && <> ({t.minutes(range.activeMinutes)})</>}</p>
          {!range.valid && <p>{t.incomplete}</p>}
          {trails.length > 1 && <p>{t.ambiguous}</p>}
          {trails.length === 0 && range.valid && <p>{t.noPhase}</p>}
          {trails.map(trail => <Statement key={trail.head.id} {...trail} anchor />)}
        </div>;
      })}
      {activity && !notes.failed && <PhaseSummary ranges={notes.ranges} total={activity.total} />}
      {notes.closed && <p>{t.locked}</p>}
      {notes.own && ranges.length > 0 && <button type="button" className="btn secondary" aria-label={t.actionOf(action, session)} onClick={event => {
        event.currentTarget.focus();
        setOpen(true);
      }}>{action}</button>}
      {open && <div className="rp-izvan"><NoteDialog notes={notes} part={part} ranges={ranges} onClose={() => setOpen(false)} /></div>}
    </div>
  );
}

function Statement({ head, earlier, anchor }: { head: NoteRow; earlier: readonly NoteRow[]; anchor?: boolean }) {
  return <>
    <p>{anchor && <>{t.segment(Number(head.eventId.split("/")[1]))}{" "}</>}<strong>{head.text}</strong> <small>{t.written(sessionDate(head.at))}</small></p>
    {earlier.length > 0 && <details><summary>{t.earlier(earlier.length)}</summary>{earlier.map(row =>
      <p key={row.id}>{row.text} <small>{t.written(sessionDate(row.at))}</small></p>)}</details>}
  </>;
}

type Picked = Phase | "none" | "previous";
function fields(rows: readonly NoteRow[], ranges: readonly PhaseRange[]) {
  return ranges.flatMap(range => {
    if (!range.valid) return [];
    const heads = trailsIn(rows, "phase", range).map(t => t.head);
    return (heads.length ? heads : [undefined]).map(head => {
      const index = head ? Number(head.eventId.split("/")[1]) : range.firstIndex;
      const value: Picked = !head || head.text === t.noPhase ? "none" : phaseOf(head) ?? "previous";
      return { index, range, head, value };
    });
  });
}

function NoteDialog({ notes, part, ranges, onClose }: { notes: Value; part: ReplaySession; ranges: PhaseRange[]; onClose: () => void }) {
  const activity = useContext(VerifiedPhaseActivity);
  const [start] = useState(() => trailsIn(notes.rows ?? [], "note", part).at(-1)?.head);
  const had = start?.text ?? "";
  const [choices] = useState(() => fields(notes.rows ?? [], ranges));
  const [bounds] = useState(() => ranges.map(r => [r.firstIndex, r.lastIndex]));
  const valid = bounds.length === ranges.length && ranges.every((r, i) =>
    r.firstIndex === bounds[i]![0] && r.lastIndex === bounds[i]![1]);
  const live = useRef(false);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const [picked, setPicked] = useState<Record<number, Picked>>({});
  const changed = choices.filter(c => picked[c.index] !== undefined && picked[c.index] !== c.value);
  const [typed, setTyped] = useState(had);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const save = async () => {
    if (!valid) { setError(t.failed.changed); return; }
    const blank = typed.trim() === "";
    const text = noteText(typed);
    if (blank && had !== "") { setError(t.keep); return; }
    if (!blank && text === null) { setError(t.tooLong); return; }
    if (blank && changed.length === 0) { setError(t.empty); return; }
    setBusy(true);
    setError(null);
    // Read first: an earlier send whose answer was lost, or another tab, may already have written this.
    const fresh = await notes.read();
    let failed: Exclude<NoteSendOutcome["kind"], "ok"> | null = fresh.kind === "ok" ? null : fresh.kind;
    if (!live.current) return;
    if (fresh.kind === "ok") {
      const now = trailsIn(fresh.rows, "note", part).at(-1)?.head;
      const sends: { input: NoteInput; stale: boolean }[] = [];
      if (text !== null && text !== had && text !== now?.text) {
        sends.push({ input: nextNote(fresh.rows, part, text), stale: now?.id !== start?.id });
      }
      const freshRanges = phaseRanges(notes.sessions, fresh.rows, activity).filter(r => r.session === part.number);
      const latest = fields(fresh.rows, freshRanges);
      if (changed.length && latest.some(c => !choices.some(before => c.index === before.index))) failed = "changed";
      for (const choice of changed) {
        const { index, range, head } = choice;
        const value = picked[index]!;
        if (value === "previous") continue;
        const current = latest.find(c => c.index === index);
        if (!current || current.range.firstIndex !== range.firstIndex || current.range.lastIndex !== range.lastIndex) {
          failed = "changed";
          break;
        }
        if (current.value === value) continue;
        const anchor = { firstIndex: index, lastIndex: index };
        sends.push({ input: nextPhase(fresh.rows, anchor, value === "none" ? null : value), stale: head?.id !== current.head?.id });
      }
      // Never over words the student has not seen.
      if (failed || sends.some((s) => s.stale)) failed = "changed";
      else for (const { input } of sends) {
        if (!live.current) break;
        const outcome = await notes.send(input);
        if (outcome.kind !== "ok") { failed = outcome.kind; break; }
      }
      if (sends.length > 0 && failed !== "forbidden" && failed !== "signedOut") await notes.read();
    }
    setBusy(false);
    if (failed === null) onClose();
    else setError(t.failed[failed]);
  };
  return (
    <ReplayDialog title={t.title(part.number)} onClose={onClose} initialFocus={field} unsaved={typed !== had || changed.length > 0}>
      <div className={panel.noteForm}>
        <label htmlFor={id}>{t.field}</label>
        <textarea ref={field} id={id} rows={4} value={typed} readOnly={busy || !notes.own} aria-invalid={error !== null} aria-describedby={error === null ? `${id}-hint` : `${id}-error ${id}-hint`} onChange={(e) => setTyped(e.currentTarget.value)} />
        <p id={`${id}-error`} role="alert">{error}</p>
        {notes.closed && <p>{t.locked}</p>}
        {choices.map(({ index, value, range, head }) => <Choice<Picked> key={index}
          label={`${t.phase}, ${t.range(range.firstIndex, range.lastIndex)}${head ? ", " + t.segment(index) : ""}`}
          value={picked[index] ?? value}
          options={[...(value === "previous" ? [["previous", t.previous(head!.text)] as const] : []),
            ["none", t.noPhase], ...PHASES.map(p => [p, t.phases[p]] as const)]}
          onPick={p => { if (!busy && notes.own) setPicked(old => ({ ...old, [index]: p })); }} />)}
        <p id={`${id}-hint`}>{t.hint}</p>
        <div className="izb"><button type="button" data-save="" aria-disabled={busy || !notes.own} onClick={() => { if (!busy && notes.own) void save(); }}>{busy ? t.saving : t.save}</button><CloseButton>{t.cancel}</CloseButton></div>
      </div>
    </ReplayDialog>
  );
}
