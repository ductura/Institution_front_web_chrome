// Pure rules of the document history screen (WEB-1802; plan M8.13, D-198 t. 6). One list of imports
// for one work, the same component and the same answer for the student and the teacher: the port
// takes no role. Whatever the imported file says about itself (name, creator, dates, revisions) is
// shown as a claim from the file, never as a fact. The contract for the import event (M8.0-S1,
// M8.9) is still a proposal, so the port is the smallest shape the plan implies; a probe answer
// stands in for it in the tests. This module makes no network call.
import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";

import { documentHistoryMessages as text } from "./messages.hr";

export type ImportSource = "docx" | "pdf";

/** What the file says about itself; every field may be absent and none is verified. */
export type FileClaims = {
  readonly fileName?: string;
  readonly creator?: string;
  readonly createdAt?: string;
  readonly modifiedAt?: string;
  readonly revisions?: number;
};

export type ImportRecord = {
  readonly id: string;
  /** When the import was recorded by the system (ISO 8601). */
  readonly importedAt: string;
  readonly source: ImportSource;
  readonly claims: FileClaims;
};

export type HistoryRead =
  | { readonly kind: "ready"; readonly imports: readonly ImportRecord[] }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

export interface DocumentHistoryPort {
  read(workId: string): Promise<HistoryRead>;
}

export type ClaimLine = { readonly key: keyof FileClaims; readonly label: string; readonly value: string; readonly text: string };

export type HistoryRow = {
  readonly id: string;
  readonly heading: string;
  readonly source: string;
  readonly claims: readonly ClaimLine[];
};

export type HistoryView =
  | { readonly kind: "ready"; readonly rows: readonly HistoryRow[] }
  | { readonly kind: "empty" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

const CLAIM_ORDER = ["fileName", "creator", "createdAt", "modifiedAt", "revisions"] as const;
const LABELS: Readonly<Record<keyof FileClaims, string>> = {
  fileName: text.fileName,
  creator: text.creator,
  createdAt: text.createdAt,
  modifiedAt: text.modifiedAt,
  revisions: text.revisions,
};

// ED-PANEL-POVIJEST: the Zagreb wall clock, written like the versions above it ("20. studenoga 2026. u 11:21").
const stampOf = (iso: string, stamp: Stamp): string => stamp.dateTime(iso) || iso;

const isDateKey = (k: keyof FileClaims): boolean => k === "createdAt" || k === "modifiedAt";

/** Every claim line carries the "tvrdnja iz datoteke" mark in its text, so no reader can miss it. */
export function claimLines(claims: FileClaims, stamp: Stamp = DEFAULT_STAMP): readonly ClaimLine[] {
  const lines: ClaimLine[] = [];
  for (const key of CLAIM_ORDER) {
    const raw = claims[key];
    if (raw === undefined || raw === null || raw === "") continue;
    if (key === "revisions" && !(Number.isInteger(raw) && (raw as number) >= 0)) continue;
    const value = isDateKey(key) ? stampOf(String(raw), stamp) : String(raw);
    lines.push({ key, label: LABELS[key], value, text: text.claimOf(LABELS[key], value) });
  }
  return lines;
}

export function historyRow(record: ImportRecord, stamp: Stamp = DEFAULT_STAMP): HistoryRow {
  return {
    id: record.id,
    heading: text.importedAt(stampOf(record.importedAt, stamp)),
    source: record.source === "pdf" ? text.sourcePdf : text.sourceDocx,
    claims: claimLines(record.claims, stamp),
  };
}

/** Newest import first; the order is by time only, never by who is reading. */
export function historyView(read: HistoryRead, stamp: Stamp = DEFAULT_STAMP): HistoryView {
  if (read.kind !== "ready") return { kind: read.kind };
  if (read.imports.length === 0) return { kind: "empty" };
  const sorted = [...read.imports].sort((a, b) => Date.parse(b.importedAt) - Date.parse(a.importedAt));
  return { kind: "ready", rows: sorted.map((record) => historyRow(record, stamp)) };
}

/** Reads through the port; a failure is "unavailable", never a made-up value. */
export async function loadHistory(port: DocumentHistoryPort, workId: string, stamp: Stamp = DEFAULT_STAMP): Promise<HistoryView> {
  try {
    return historyView(await port.read(workId), stamp);
  } catch {
    return { kind: "unavailable" };
  }
}
