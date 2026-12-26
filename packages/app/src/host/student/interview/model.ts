// Rules of the student's interview page (WEB-1531), kept apart from React so they are tested directly.
import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";
import { interviewMessages as text } from "./messages.hr";
import { EXPLANATION_MAX_CHARS, NOTE_FORMATS, NOTE_MAX_BYTES, NOTE_NAME_MAX, type InterviewPort, type InterviewQuestion, type InterviewRead, type InterviewWrite } from "./port";

export function megabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toLocaleString("hr-HR", { maximumFractionDigits: 1 })} MB`;
}

/** The student sees exactly the questions the teacher sees: general ones first, then by paragraph. */
export function orderedQuestions(questions: readonly InterviewQuestion[]): InterviewQuestion[] {
  return [...questions].sort((a, b) => Number(a.paragraphRef !== null) - Number(b.paragraphRef !== null));
}

/** Keep non-numeric references exactly as supplied with the invitation. */
export function paragraphLabel(ref: string | null): string {
  return ref === null ? text.generalQuestion : /^\d+$/.test(ref) ? text.paragraphQuestion(ref) : ref;
}

export function explanationError(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === "") return text.errors.empty;
  return trimmed.length > EXPLANATION_MAX_CHARS ? text.errors.tooLong.replace("{max}", String(EXPLANATION_MAX_CHARS)) : null;
}

/** A date and time of the server (ISO) or a day (YYYY-MM-DD) as the page shows it. */
export function shownDate(value: string, stamp: Stamp = DEFAULT_STAMP): string {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(day ? `${value}T12:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return value;
  return day ? stamp.date(date) : stamp.dateTime(date);
}

/** "Petak, 4. prosinca u 10:30", or without the time for a date alone, in the reader's zone and clock. */
export function wordDate(value: string, region: { readonly region: { readonly timeZone: string }; readonly time: (instant: Date) => string }): string {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(day ? `${value}T12:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return value;
  const words = new Intl.DateTimeFormat("hr-HR", { timeZone: day ? "UTC" : region.region.timeZone, weekday: "long", day: "numeric", month: "long" }).format(date);
  const shown = words.charAt(0).toUpperCase() + words.slice(1);
  return day ? shown : `${shown} u ${region.time(date)}`;
}

/** Error line for a refused note, or null when it may be sent. */
export function noteError(file: { name: string; size: number }): string | null {
  if (file.size === 0) return text.errors.fileEmpty;
  const name = file.name.trim();
  const lower = name.toLowerCase();
  if (!NOTE_FORMATS.some((ext) => lower.endsWith(ext)) || file.size > NOTE_MAX_BYTES) {
    return file.size > NOTE_MAX_BYTES ? text.errors.fileTooLarge.replace("{size}", megabytes(NOTE_MAX_BYTES)) : text.errors.fileType.replace("{formats}", NOTE_FORMATS.join(", "));
  }
  return name.length > NOTE_NAME_MAX ? text.errors.fileName.replace("{max}", String(NOTE_NAME_MAX)) : null;
}

export async function sendExplanation(port: InterviewPort, id: string, questionId: string | null, value: string): Promise<InterviewWrite> {
  if (explanationError(value) !== null) return { kind: "rejected" };
  try { return await port.explain(id, { questionId, text: value.trim() }); }
  catch { return { kind: "unavailable" }; }
}

export async function attachNote(port: InterviewPort, id: string, file: File): Promise<InterviewWrite | { kind: "invalid"; message: string }> {
  const message = noteError(file);
  if (message !== null) return { kind: "invalid", message };
  if (port.attachNote === undefined) return { kind: "unavailable" };
  try { return await port.attachNote(id, file); }
  catch { return { kind: "unavailable" }; }
}

/** The note action is offered only to an invited student before the interview is held. */
export function canAttach(read: InterviewRead): boolean { return read.kind === "ready" && read.heldAt === null; }

/**
 * The page after a note: it is listed only with the server's confirmation, under the server's name.
 * A held interview (409) ends the action; any other answer leaves the list as it was.
 */
export function afterAttach(read: Extract<InterviewRead, { kind: "ready" }>, result: InterviewWrite): {
  readonly read: Extract<InterviewRead, { kind: "ready" }>; readonly message: string; readonly saved: boolean;
} {
  if (result.kind === "saved") {
    const name = result.note;
    const listed = name === undefined || read.attachments.includes(name) ? read : { ...read, attachments: [...read.attachments, name] };
    return { read: listed, message: text.noteSaved, saved: true };
  }
  if (result.kind === "held") return { read, message: text.noteHeld, saved: false };
  return { read, message: result.kind === "rejected" ? text.noteRejected : text.noteFailed, saved: false };
}

/**
 * The page after a send: an explanation counts as sent only with the server's confirmation, and then it is
 * the server's copy that is listed. Any other answer leaves the read as it was and keeps the draft.
 */
export function afterSend(read: Extract<InterviewRead, { kind: "ready" }>, result: InterviewWrite): {
  readonly read: Extract<InterviewRead, { kind: "ready" }>; readonly sent: boolean; readonly message: string;
} {
  if (result.kind !== "saved") {
    // After a lost answer or a 5xx the explanation may already be stored, so the page never says it was not sent.
    const message = result.kind === "rejected" ? text.rejected : result.kind === "unavailable" ? text.unknown : text.failed;
    return { read, sent: false, message };
  }
  const explanation = result.explanation;
  const known = explanation === undefined || read.explanations.some((e) => e.id === explanation.id);
  return { read: known ? read : { ...read, explanations: [...read.explanations, explanation] }, sent: true, message: text.sent };
}
