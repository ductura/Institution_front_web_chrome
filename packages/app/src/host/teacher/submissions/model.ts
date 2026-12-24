// Pure rules of the teacher's submissions table and the read-only submitted version (WEB-1502;
// plan M7.2). The "after the deadline" tag is the server's `late` flag as it is: nothing here
// compares a time with a deadline. This module makes no network call; the page that mounts the
// screen passes the port (src/client/teacher-submissions.ts).
import type { SubmissionsRead, SubmittedRow, VersionRead } from "../../../../../../src/client/teacher-submissions.ts";
import { deriveBibliography, deriveFootnoteNotes, formatCitation } from "../../../../../editor-core/src/document/citation/index.ts";
import { validateVersionedDocument } from "../../../../../editor-core/src/document/document/validate.ts";
import {
  isMark, marksAreCanonical, type CanonicalDocumentV2, type CanonicalDocumentV3, type CanonicalDocumentV4, type CanonicalDocumentV5, type InlineNode,
} from "../../../../../editor-core/src/document/document/schema.ts";
import { validateDocumentV4, validateDocumentV5 } from "../../../../../editor-core/src/document/document/validate-v4.ts";
import { submissionsMessages as text } from "./messages.hr";
import { DEFAULT_REFERENCE_STYLE, type ReferenceStyle } from "./work-style";
import { v4ViewMessages } from "./v4-view/messages.hr";

export type DocumentBlock = { readonly kind: "heading" | "paragraph" | "bulletItem" | "quote"; readonly text: string; readonly runs?: readonly InlineNode[] };
export type DocumentView =
  | { readonly kind: "ready"; readonly blocks: readonly DocumentBlock[]; readonly literature?: readonly string[]; readonly notes?: readonly string[] }
  | { readonly kind: "v3"; readonly document: CanonicalDocumentV3 }
  // A v5 document (ED-OGL-POPISI) is read by the same rich view, which shows its list levels.
  | { readonly kind: "v4"; readonly document: CanonicalDocumentV4 | CanonicalDocumentV5 }
  | { readonly kind: "unreadable" };

const KINDS: ReadonlySet<string> = new Set(["heading", "paragraph", "bulletItem", "quote"]);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Keep the legacy plain-text representation when no formatting was submitted. */
function legacyBlock(kind: DocumentBlock["kind"], runs: InlineNode[]): DocumentBlock {
  const text = runs.map((run) => run.text).join("");
  return runs.some((run) => run.marks.length > 0) ? { kind, text, runs } : { kind, text };
}

/**
 * A read-only view. Validate v3 and v4 in their own formats and never rewrite the submitted bytes. `style` forms the
 * citations of a v2 document here; a v3 or later one is formed where it is drawn.
 */
export function documentBlocks(document: string, style: ReferenceStyle = DEFAULT_REFERENCE_STYLE): DocumentView {
  let parsed: unknown;
  try {
    parsed = JSON.parse(document);
  } catch {
    return { kind: "unreadable" };
  }
  if (isObject(parsed) && parsed.schemaVersion === 3) {
    const outcome = validateVersionedDocument(parsed);
    return outcome.ok && outcome.doc.schemaVersion === 3 ? { kind: "v3", document: outcome.doc } : { kind: "unreadable" };
  }
  if (isObject(parsed) && parsed.schemaVersion === 4) {
    const outcome = validateDocumentV4(parsed);
    return outcome.ok ? { kind: "v4", document: outcome.doc } : { kind: "unreadable" };
  }
  if (isObject(parsed) && parsed.schemaVersion === 5) {
    const outcome = validateDocumentV5(parsed);
    return outcome.ok ? { kind: "v4", document: outcome.doc } : { kind: "unreadable" };
  }
  if (!isObject(parsed) || (parsed.schemaVersion !== 1 && parsed.schemaVersion !== 2) || !Array.isArray(parsed.nodes)) {
    return { kind: "unreadable" };
  }
  if (parsed.schemaVersion === 2 && JSON.stringify(parsed.nodes).includes('"citation"')) return citedBlocks(parsed, style);
  const blocks: DocumentBlock[] = [];
  for (const node of parsed.nodes as unknown[]) {
    if (!isObject(node) || typeof node.type !== "string" || !KINDS.has(node.type) || !Array.isArray(node.children)) return { kind: "unreadable" };
    const runs: InlineNode[] = [];
    for (const child of node.children as unknown[]) {
      if (!isObject(child) || child.type !== "text" || typeof child.text !== "string") return { kind: "unreadable" };
      // Legacy previews can omit marks. Never silently flatten a supplied malformed mark list.
      const marks = child.marks === undefined ? [] : child.marks;
      if (!Array.isArray(marks) || !marks.every(isMark) || !marksAreCanonical(marks)) return { kind: "unreadable" };
      runs.push({ type: "text", text: child.text, marks });
    }
    blocks.push(legacyBlock(node.type as DocumentBlock["kind"], runs));
  }
  return { kind: "ready", blocks };
}

/** A v2 document with citations: validated as a whole, the citations as their in-text form, the literature listed. */
function citedBlocks(parsed: Record<string, unknown>, { style, footnotes }: ReferenceStyle): DocumentView {
  const outcome = validateVersionedDocument(parsed);
  if (!outcome.ok || outcome.doc.schemaVersion !== 2) return { kind: "unreadable" };
  const doc: CanonicalDocumentV2 = outcome.doc;
  const bibliography = deriveBibliography(doc, style);
  let note = 0;
  const blocks = doc.nodes.map((node) => legacyBlock(node.type, node.children.map((child): InlineNode =>
    child.type === "citation"
      ? footnotes
        ? { type: "text", text: ` [${++note}]`, marks: [] }
        : { type: "text", text: formatCitation(child, bibliography, style) ?? v4ViewMessages.citationOrphan, marks: [] }
      : child)));
  const literature = bibliography.entries.map((entry) => entry.text);
  if (!footnotes) return { kind: "ready", blocks, literature };
  const notes = deriveFootnoteNotes(doc as unknown as CanonicalDocumentV3, style).map((entry) => entry.text);
  return { kind: "ready", blocks, literature, notes };
}

const MINUTE_FORMAT = new Intl.DateTimeFormat("hr-HR", {
  timeZone: "Europe/Zagreb", day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit",
});

/** The submission time in Zagreb time. */
export function submittedAt(minute: string): string {
  return MINUTE_FORMAT.format(new Date(minute));
}

/** The card's line about the submission time; the time is not shown while names are hidden (ARH-S8c). */
export function timeLine(row: SubmittedRow): string {
  return row.requestedMinute === null ? text.timeHidden : `${text.time}: ${submittedAt(row.requestedMinute)}`;
}

/** The tag of a row: only the recorded `late` flag decides it. */
export function lateTag(row: SubmittedRow): string | null {
  return row.late ? text.late : null;
}

/**
 * The message of a read that is not ready. A list refused or not found (403 and 404 alike) says
 * only that the assignment is not among the teacher's: nothing about it is shown, nor retried.
 */
export function failureMessage(read: SubmissionsRead | VersionRead, scope: "list" | "version" = "version"): string {
  switch (read.kind) {
    case "session-expired": return text.signedOut;
    case "greska": return scope === "list" ? text.noAccess : text.notFound;
    default: return text.unavailable;
  }
}

/** Every submitted row opens: the detail is read by student, and the server records the opening. */
export function canOpen(row: SubmittedRow): boolean {
  return Number.isInteger(row.revision);
}

/** A read kept with the assignment it was made for. */
export type ForAssignment<T> = { readonly assignmentId: string } & T;
export type ListState = ForAssignment<{ readonly read: SubmissionsRead }> | null;
/** The open version panel: the row asked for and its read. */
export type VersionPanel = ForAssignment<{ readonly row: SubmittedRow; readonly read: VersionRead | "loading" | "changed" }> | null;

/** Only what was read for the assignment shown now: another assignment's rows or version are never shown under it. */
export function forAssignment<T extends ForAssignment<object>>(state: T | null, assignmentId: string): T | null {
  return state !== null && state.assignmentId === assignmentId ? state : null;
}

/** The panel after a version read answers: an answer for a row no longer open (another opened, or closed) is dropped. */
export function answeredPanel(panel: VersionPanel, assignmentId: string, row: SubmittedRow, read: VersionRead): VersionPanel {
  const pending = forAssignment(panel, assignmentId);
  if (!pending || pending.read !== "loading" || pending.row.studentId !== row.studentId ||
    pending.row.revision !== row.revision || pending.row.documentId !== row.documentId) return panel;
  // The endpoint is keyed by student, not revision. A later submission can win the race.
  if (read.kind === "ready") {
    if (read.version.studentId !== row.studentId) return { ...pending, read: { kind: "nepoznato" } };
    if (read.version.revision !== row.revision) return { ...pending, read: "changed" };
  }
  return { ...pending, read };
}

/** Whether a list failure offers "Pokušaj ponovno": a refusal or a missing assignment is final, never retried. */
export function canRetry(read: SubmissionsRead): boolean {
  return read.kind !== "greska";
}

/** While one version is being read, no other opening is asked: each opening is recorded by the server. */
export function isOpening(panel: VersionPanel): boolean {
  return panel !== null && panel.read === "loading";
}

/** The accessible name of a row's open button, naming the student (the visible text is the same in every row). */
export function openLabel(student: string): string {
  return `${text.open}: ${student}`;
}
