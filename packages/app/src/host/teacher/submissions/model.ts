// Pure rules of the teacher's submissions table and the read-only submitted version (WEB-1502;
// plan M7.2). The "after the deadline" tag is the server's `late` flag as it is: nothing here
// compares a time with a deadline. This module makes no network call; the page that mounts the
// screen passes the port (src/client/teacher-submissions.ts).
import type { SubmissionsRead, SubmittedRow, VersionRead } from "../../../../../../src/client/teacher-submissions.ts";
import { deriveBibliography, formatCitation } from "../../../../../editor-core/src/document/citation/index.ts";
import { validateVersionedDocument } from "../../../../../editor-core/src/document/document/validate.ts";
import { citationStyleOf, DEFAULT_STYLE_ID } from "../../editor/citation-styles/catalog";
import type { CanonicalDocumentV2 } from "../../../../../editor-core/src/document/document/schema.ts";
import { validateDocumentV4 } from "../../../../../editor-core/src/document/document/validate-v4.ts";
import type { CanonicalDocumentV4 } from "../../../../../editor-core/src/document/document/schema.ts";
import { submissionsMessages as text } from "./messages.hr";
import { v4ViewMessages } from "./v4-view/messages.hr";

export type DocumentBlock = { readonly kind: "heading" | "paragraph" | "bulletItem" | "quote"; readonly text: string };
export type DocumentView =
  | { readonly kind: "ready"; readonly blocks: readonly DocumentBlock[]; readonly literature?: readonly string[] }
  | { readonly kind: "v4"; readonly document: CanonicalDocumentV4 }
  | { readonly kind: "unreadable" };

const KINDS: ReadonlySet<string> = new Set(["heading", "paragraph", "bulletItem", "quote"]);
const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The blocks of a submitted v1 or v2 document, or the whole validated document of a v4 one (formula,
 * code, box, table and image are shown by `v4-view/V4Blocks`, read only). Anything this view cannot show as it was submitted
 * (another schema version, an unknown block, a citation) makes the whole document unreadable
 * instead of being left out. ED-PREDAJE-PRIKAZ: a v2 citation is shown as its in-text form with the list of
 * literature under the text (the default style: the contract gives the teacher's read no citation style, TODO(ugovor)).
 */
export function documentBlocks(document: string): DocumentView {
  let parsed: unknown;
  try {
    parsed = JSON.parse(document);
  } catch {
    return { kind: "unreadable" };
  }
  if (isObject(parsed) && parsed.schemaVersion === 4) {
    const outcome = validateDocumentV4(parsed);
    return outcome.ok ? { kind: "v4", document: outcome.doc } : { kind: "unreadable" };
  }
  if (!isObject(parsed) || (parsed.schemaVersion !== 1 && parsed.schemaVersion !== 2) || !Array.isArray(parsed.nodes)) {
    return { kind: "unreadable" };
  }
  if (parsed.schemaVersion === 2 && JSON.stringify(parsed.nodes).includes('"citation"')) return citedBlocks(parsed);
  const blocks: DocumentBlock[] = [];
  for (const node of parsed.nodes as unknown[]) {
    if (!isObject(node) || typeof node.type !== "string" || !KINDS.has(node.type) || !Array.isArray(node.children)) return { kind: "unreadable" };
    let joined = "";
    for (const child of node.children as unknown[]) {
      if (!isObject(child) || child.type !== "text" || typeof child.text !== "string") return { kind: "unreadable" };
      joined += child.text;
    }
    blocks.push({ kind: node.type as DocumentBlock["kind"], text: joined });
  }
  return { kind: "ready", blocks };
}

/** A v2 document with citations: validated as a whole, the citations as their in-text form, the literature listed. */
function citedBlocks(parsed: Record<string, unknown>): DocumentView {
  const outcome = validateVersionedDocument(parsed);
  const style = citationStyleOf(DEFAULT_STYLE_ID);
  if (!outcome.ok || outcome.doc.schemaVersion !== 2 || style === null) return { kind: "unreadable" };
  const doc: CanonicalDocumentV2 = outcome.doc;
  const bibliography = deriveBibliography(doc, style);
  const blocks = doc.nodes.map((node): DocumentBlock => ({
    kind: node.type,
    text: node.children.map((child) => child.type === "citation"
      ? (formatCitation(child, bibliography, style) ?? v4ViewMessages.citationOrphan) : child.text).join(""),
  }));
  return { kind: "ready", blocks, literature: bibliography.entries.map((entry) => entry.text) };
}

const MINUTE_FORMAT = new Intl.DateTimeFormat("hr-HR", {
  timeZone: "Europe/Zagreb", day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit",
});

/** The submission time in Zagreb time, or a dash when the server names none. */
export function submittedAt(row: SubmittedRow): string {
  return row.requestedMinute === null ? text.noTime : MINUTE_FORMAT.format(new Date(row.requestedMinute));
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
export type VersionPanel = ForAssignment<{ readonly row: SubmittedRow; readonly read: VersionRead | "loading" }> | null;

/** Only what was read for the assignment shown now: another assignment's rows or version are never shown under it. */
export function forAssignment<T extends ForAssignment<object>>(state: T | null, assignmentId: string): T | null {
  return state !== null && state.assignmentId === assignmentId ? state : null;
}

/** The panel after a version read answers: an answer for a row no longer open (another opened, or closed) is dropped. */
export function answeredPanel(panel: VersionPanel, assignmentId: string, row: SubmittedRow, read: VersionRead): VersionPanel {
  return forAssignment(panel, assignmentId)?.row.studentId === row.studentId ? { assignmentId, row, read } : panel;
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
