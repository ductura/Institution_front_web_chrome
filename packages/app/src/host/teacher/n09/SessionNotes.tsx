"use client";

// R-52 and R-84: what the student says of a session. Only the student whose work it is can write.
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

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

type Check = { checking?: boolean; unavailable?: boolean; onConflict?: () => void };
type Value = Check & {
  rows: readonly NoteRow[] | null; failed: boolean; own: boolean; closed: boolean;
  sessions: readonly ReplaySession[]; ranges: readonly PhaseRange[];
  read: () => Promise<NotesOutcome>; send: (input: NoteInput, live: () => boolean) => Promise<NoteSendOutcome>;
};
const Notes = createContext<Value | null>(null);
const mounted = () => true;

export function SessionNotes({ documentId, sessions, own = false, closed = false, current = mounted, checking, unavailable, onConflict, port = sessionNotes, children }: Check & {
  documentId: string; sessions: readonly ReplaySession[]; own?: boolean; closed?: boolean; current?: () => boolean;
  port?: SessionNotesPort; children: ReactNode;
}) {
  const [state, setState] = useState<{ of: string; rows: readonly NoteRow[] | null; failed: boolean }>({ of: documentId, rows: null, failed: false });
  const activity = useContext(VerifiedPhaseActivity);
  const scope = useMemo(() => ({ documentId, current, port, sessions }), [documentId, current, port, sessions]);
  const active = useRef<typeof scope | null>(null);
  const ticket = useRef(0);
  const writable = own && !closed && !checking && !unavailable;
  // A new authorization or split never revives a POST held under an earlier one.
  const permission = useMemo(() => ({ writable, scope, activity }), [writable, scope, activity]);
  const latest = useRef<typeof permission | null>(null);
  useLayoutEffect(() => { latest.current = permission; return () => { latest.current = null; }; }, [permission]);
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
    rows, failed: state.of === documentId && state.failed, own: writable, closed, sessions, ranges, read, checking, unavailable, onConflict,
    send: async (input, live) => {
      const allowed = () => live() && active.current === scope && latest.current === permission && writable && current();
      if (!allowed()) return { kind: "changed" };
      const result = await port.send(documentId, input, allowed);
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

function SubmissionNotice({ notes }: { notes: Value }) {
  if (notes.checking) return <p role="status">{t.checking}</p>;
  if (!notes.closed && !notes.unavailable) return null;
  return <div><p role="status">{notes.closed ? t.locked : t.unavailableHistory}</p>
    {notes.onConflict && <button type="button" className="btn secondary" onClick={notes.onConflict}>{t.verify}</button>}
  </div>;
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
      {!open && <SubmissionNotice notes={notes} />}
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

type Attempt = { input: NoteInput; accepted: boolean };

/** A later read may advance a field only by the exact correction this dialog sent.
 * An answer lost in transit is safe to retry if the original predecessor still stands. */
function follows(before: readonly NoteRow[], after: readonly NoteRow[], part: ReplaySession, sent: Attempt[]) {
  const heads = (rows: readonly NoteRow[]) =>
    [...trailsIn(rows, "note", part), ...trailsIn(rows, "phase", part)].map(trail => trail.head);
  const old = new Map(heads(before).map(r => [r.eventId, r]));
  const rows = heads(after);
  const next = new Map(rows.map(r => [r.eventId, r]));
  if (next.size !== rows.length) return false;
  const kept = new Map(after.map(r => [r.id, r]));
  const attempts = new Map(sent.map(s => [s.input.eventId, s]));
  for (const key of new Set([...old.keys(), ...next.keys(), ...attempts.keys()])) {
    const prior = old.get(key);
    if (prior) {
      const previous = kept.get(prior.id);
      if (previous?.eventId !== key || previous.text !== prior.text || previous.supersedes !== prior.supersedes) return false;
    }
    const row = next.get(key);
    const attempt = attempts.get(key);
    if (prior?.id === row?.id) {
      if (attempt?.accepted) return false;
    } else if (!attempt || !row || row.text !== attempt.input.text ||
      row.supersedes !== attempt.input.supersedes || row.supersedes !== (prior?.id ?? null)) return false;
  }
  return true;
}

function NoteDialog({ notes, part, ranges, onClose }: { notes: Value; part: ReplaySession; ranges: PhaseRange[]; onClose: () => void }) {
  const activity = useContext(VerifiedPhaseActivity);
  const [baseline, setBaseline] = useState(() => notes.rows ?? []);
  const attempts = useRef<Attempt[]>([]);
  const had = trailsIn(baseline, "note", part).at(-1)?.head.text ?? "";
  const [original] = useState(ranges);
  const choices = fields(baseline, original);
  const [bounds] = useState(() => ranges.map(r => [r.firstIndex, r.lastIndex]));
  const valid = bounds.length === ranges.length && ranges.every((r, i) =>
    r.firstIndex === bounds[i]![0] && r.lastIndex === bounds[i]![1]);
  const live = useRef(false);
  useLayoutEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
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
    if (blank && !changed.length && !attempts.current.length && error !== t.failed.unavailable) { setError(t.empty); return; }
    setBusy(true);
    setError(null);
    const fresh = await notes.read();
    let failed: Exclude<NoteSendOutcome["kind"], "ok"> | null = fresh.kind === "ok" ? null : fresh.kind;
    if (!live.current) return;
    if (fresh.kind === "ok") {
      if (!follows(baseline, fresh.rows, part, attempts.current)) failed = "changed";
      else {
        setBaseline(fresh.rows);
        attempts.current = [];
        const now = trailsIn(fresh.rows, "note", part).at(-1)?.head;
        if (blank && now) { setBusy(false); setError(t.keep); return; }
        const sends: NoteInput[] = [];
        if (text !== null && text !== now?.text) sends.push(nextNote(fresh.rows, part, text));
        const latest = fields(fresh.rows, phaseRanges(notes.sessions, fresh.rows, activity).filter(r => r.session === part.number));
        for (const choice of choices) {
          const value = picked[choice.index] ?? choice.value;
          const current = latest.find(c => c.index === choice.index);
          if (!current || current.range.firstIndex !== choice.range.firstIndex || current.range.lastIndex !== choice.range.lastIndex) {
            failed = "changed";
            break;
          }
          if (current.value === value) continue;
          if (value === "previous") { failed = "changed"; break; }
          const anchor = { firstIndex: choice.index, lastIndex: choice.index };
          sends.push(nextPhase(fresh.rows, anchor, value === "none" ? null : value));
        }
        if (!failed) for (const input of sends) {
          if (!live.current) break;
          const result = await notes.send(input, () => live.current);
          if (result.kind === "ok" || result.kind === "unavailable") {
            attempts.current.push({ input, accepted: result.kind === "ok" });
          }
          if (result.kind !== "ok") { failed = result.kind; break; }
        }
        if (sends.length && failed !== "forbidden" && failed !== "signedOut") {
          const after = await notes.read();
          if (!live.current) return;
          if (after.kind !== "ok") failed ??= after.kind;
          else if (!follows(fresh.rows, after.rows, part, attempts.current)) failed = "changed";
          else {
            setBaseline(after.rows);
            attempts.current = [];
          }
        }
      }
    }
    setBusy(false);
    if (failed === null) onClose();
    else setError(t.failed[failed]);
  };
  return (
    <ReplayDialog title={t.title(part.number)} onClose={onClose} initialFocus={field} unsaved={attempts.current.length > 0 || typed !== had || changed.length > 0}>
      <div className={panel.noteForm}>
        <label htmlFor={id}>{t.field}</label>
        <textarea ref={field} id={id} rows={4} value={typed} readOnly={busy || !notes.own} aria-invalid={error !== null} aria-describedby={error === null ? `${id}-hint` : `${id}-error ${id}-hint`} onChange={(e) => setTyped(e.currentTarget.value)} />
        <p id={`${id}-error`} role="alert">{error}</p>
        <SubmissionNotice notes={notes} />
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
