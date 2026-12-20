// PROC-DODATAK-WORD: pure helpers of the screen "Poveži dokument iz Worda".
import { addinWordText as t } from "./messages.hr";
import type { AddinRecord, Link } from "./read";
import { DEFAULT_STAMP, type Stamp } from "../../settings/region/region";

/** The path of the screen for one assignment. */
export const addinWordPath = (assignmentId: string) => `/student/zadatak/${encodeURIComponent(assignmentId)}/dokument-iz-worda`;

/** "ABCDEFGH" as "ABCD-EFGH", easier to copy by eye; the add-in ignores the hyphen. */
export function groupCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

export function timeOf(iso: string | null, stamp: Stamp = DEFAULT_STAMP): string {
  if (iso === null) return "";
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : stamp.dateTime(date);
}

export function charactersOf(n: number): string {
  const tens = n % 100;
  const ones = n % 10;
  const form = ones === 1 && tens !== 11 ? t.characters.one : ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? t.characters.few : t.characters.many;
  return form.replace("{n}", n.toLocaleString("hr-HR"));
}

export function sourceOf(source: AddinRecord["source"]): string {
  return source === "addin_word" ? t.sourceWord : t.sourceLibreoffice;
}

export function kindOf(record: AddinRecord): string {
  if (record.kind === "paste") return t.kindPaste;
  return record.trigger === "save" ? `${t.kindSnapshot}, ${t.triggerSave}` : t.kindSnapshot;
}

/** The line of the link's state; null (no link) has its own. */
export function stateLine(link: Link | null, stamp: Stamp = DEFAULT_STAMP): string {
  if (link === null) return t.none;
  if (link.state === "pending") return t.pending;
  if (link.state === "expired") return t.expired;
  if (link.state === "revoked") return t.revoked.replace("{when}", timeOf(link.revokedAt, stamp));
  const app = link.source === "addin_libreoffice" ? t.appLibreoffice : t.appWord;
  return t.paired.replace("{app}", app).replace("{when}", timeOf(link.pairedAt, stamp));
}
