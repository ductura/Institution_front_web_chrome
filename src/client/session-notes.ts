// What a student says of their own writing (R-52, R-84): a note and a phase beside a part of the record. Both are explanations
// of the work (work.event-explanations.*): only ever added, so a changed note names the one it replaces and that one stays.
// A note is bound to a segment of the record, never to a session's number: however the record is later parted into sessions, it
// stands with the part that holds its segment. The phase is only ever what the student chose; nothing here works one out.
import { browserTransport, createApi } from "./api";

type Api = ReturnType<typeof createApi>;

/** Longest note, in code points: the route's own limit. */
export const MAX_NOTE_LENGTH = 1000;
export const PHASES = ["draft", "development", "revision", "final"] as const;
export type Phase = (typeof PHASES)[number];
type What = "note" | "phase";

/** What is kept for a phase: a word a person can read in the export of the evidence too. */
export const PHASE_TEXT = { draft: "Nacrt", development: "Razrada", revision: "Revizija", final: "Završna", none: "Bez oznake" } as const;
const PREFIX: Record<What, string> = { note: "session-note/", phase: "session-phase/" };

export type NoteRow = { readonly id: string; readonly eventId: string; readonly text: string; readonly supersedes: string | null; /** When the server took it. */ readonly at: string };
/** What a send names; the id and the time are the server's. */
export type NoteInput = Omit<NoteRow, "id" | "at">;
export type NotesOutcome = { readonly kind: "ok"; readonly rows: readonly NoteRow[] } | { readonly kind: "signedOut" | "forbidden" | "unavailable" };
/** `changed`: another tab was first; the list has to be read again. */
export type NoteSendOutcome = { readonly kind: "ok" } | { readonly kind: "signedOut" | "forbidden" | "invalid" | "changed" | "unavailable" };

export interface SessionNotesPort {
  list(documentId: string): Promise<NotesOutcome>;
  send(documentId: string, input: NoteInput, current?: () => boolean): Promise<NoteSendOutcome>;
}

export type Segments = { readonly firstIndex: number; readonly lastIndex: number };
/** The standing word on one thing, with the ones it replaced, newest first. */
export type Trail = { readonly head: NoteRow; readonly earlier: readonly NoteRow[] };

function segmentOf(eventId: string, what: What): number | null {
  if (!eventId.startsWith(PREFIX[what])) return null;
  const rest = eventId.slice(PREFIX[what].length);
  return /^(0|[1-9]\d{0,8})$/.test(rest) ? Number(rest) : null;
}

/** Every trail of `what` whose segment lies in the part, in the order of the record. */
export function trailsIn(rows: readonly NoteRow[], what: What, part: Segments): Trail[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const replaced = new Set(rows.filter(r => r.supersedes !== null && byId.get(r.supersedes)?.eventId === r.eventId).map(r => r.supersedes));
  return rows
    .flatMap((head) => {
      const at = segmentOf(head.eventId, what);
      if (at === null || at < part.firstIndex || at > part.lastIndex || replaced.has(head.id)) return [];
      const earlier: NoteRow[] = [];
      for (let next = head.supersedes; next !== null; next = earlier.at(-1)!.supersedes) {
        const row = byId.get(next);
        if (row === undefined || row.eventId !== head.eventId || earlier.includes(row)) break;
        earlier.push(row);
      }
      return [{ at, trail: { head, earlier } }];
    })
    .sort((a, b) => a.at - b.at)
    .map(({ trail }) => trail);
}

/** The phase a kept word names, or null when the student chose none or took it back. */
export const phaseOf = (row: NoteRow | undefined): Phase | null => PHASES.find((phase) => PHASE_TEXT[phase] === row?.text) ?? null;
/** Old words are testimony too. Never reinterpret them as one of the four new labels. */
export function phaseIn(rows: readonly NoteRow[], part: Segments): Phase | null {
  const trails = trailsIn(rows, "phase", part);
  if (trails.length !== 1) return null;
  const { head, earlier } = trails[0]!;
  if ((earlier.at(-1) ?? head).supersedes !== null) return null;
  return phaseOf(head);
}

/** The text as the route takes it, or null when it would refuse it. */
export function noteText(typed: string): string | null {
  const text = typed.replace(/\r\n?/g, "\n").trim().normalize("NFC");
  return text === "" || [...text].length > MAX_NOTE_LENGTH ? null : text;
}

/** The next word on the part: it replaces the last trail there is, or begins one at the part's first segment. */
function next(rows: readonly NoteRow[], what: What, part: Segments, text: string): NoteInput {
  const head = trailsIn(rows, what, part).at(-1)?.head;
  return { eventId: head?.eventId ?? `${PREFIX[what]}${part.firstIndex}`, text, supersedes: head?.id ?? null };
}
export const nextNote = (rows: readonly NoteRow[], part: Segments, text: string) => next(rows, "note", part, text);
export function nextPhase(rows: readonly NoteRow[], part: Segments, phase: Phase | null): NoteInput {
  if (!Number.isSafeInteger(part.firstIndex) || !Number.isSafeInteger(part.lastIndex) ||
      part.firstIndex < 0 || part.firstIndex > part.lastIndex || part.lastIndex > 999999999 ||
      (phase !== null && !PHASES.includes(phase))) throw new RangeError("Invalid phase or segment");
  const trails = trailsIn(rows, "phase", part);
  if (trails.length > 1) throw new RangeError("Choose one phase anchor");
  return next(rows, "phase", part, PHASE_TEXT[phase ?? "none"]);
}

const statusFailure = (status: number): "signedOut" | "forbidden" | "unavailable" =>
  status === 401 ? "signedOut" : status === 403 || status === 404 ? "forbidden" : "unavailable";

type Wire = { readonly explanationId: string; readonly eventId: string; readonly text: string | null; readonly supersedes: string | null; readonly createdAt: string };

export function createSessionNotes(call: Api): SessionNotesPort {
  return {
    async list(documentId) {
      try {
        const result = await call("work.event-explanations.get", { params: { documentId }, query: undefined, body: undefined });
        if (!result.ok) return { kind: statusFailure(result.status) };
        // The other explanations of the work (of a paste, of a sign) are not these and stay out.
        return { kind: "ok", rows: (result.body.explanations as readonly Wire[]).flatMap((r) =>
          r.text === null || (segmentOf(r.eventId, "note") ?? segmentOf(r.eventId, "phase")) === null ? []
            : [{ id: r.explanationId, eventId: r.eventId, text: r.text, supersedes: r.supersedes, at: r.createdAt }]) };
      } catch {
        return { kind: "unavailable" };
      }
    },
    async send(documentId, { eventId, text, supersedes }) {
      try {
        const result = await call("work.event-explanations.post", { params: { documentId }, query: undefined, body: { eventId, context: "other", text, supersedes } });
        if (result.ok) return { kind: "ok" };
        if (result.status === 409) return { kind: "changed" };
        if (result.status === 422 || result.code === "client_rejected") return { kind: "invalid" };
        return { kind: statusFailure(result.status) };
      } catch {
        return { kind: "unavailable" };
      }
    },
  };
}

/** The page's own port; the client is made at the first call, when there is a page. */
export const sessionNotes: SessionNotesPort = {
  list: (documentId) => createSessionNotes(createApi()).list(documentId),
  send: (documentId, input, current) => createSessionNotes(createApi({
    fetchImpl: async (target, init) => {
      // createApi may wait for a second factor and repeat a refused request.
      if (!current?.()) throw new Error("stale_session_note");
      return browserTransport(target, init);
    },
  })).send(documentId, input),
};
