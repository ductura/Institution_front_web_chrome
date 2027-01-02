// WEB-1803, WEB-2005: what the export screens share. The PDF itself comes through work.export-pdf.get (see pdf.ts);
// the submission package still downloads a prepared file from the path the server gave.
import { browserTransport } from "../../../../../../src/client/api";
import { pagedHr } from "../paged/messages.hr";
import type { TitlePageValues } from "../paged/title-page";
import type { DownloadResult } from "./preparation";

/** The browser downloads the file from the path the server gave, with the session's cookie. */
export async function downloadFromServer(path: string, signal: AbortSignal): Promise<DownloadResult> {
  const response = await browserTransport(path, {
    method: "GET", credentials: "same-origin", cache: "no-store", redirect: "error", signal,
  });
  return response.ok ? { ok: true, blob: await response.blob() } : { ok: false, status: response.status };
}

// An existing portfolio download keeps its title, without looking up personal information.
export function pdfFileName(title: string): string {
  const name = title.trim().replace(/[<>:"/\\|?*\p{Cc}]/gu, "_").replace(/[. ]+$/u, "");
  return `${name || "rad"}.pdf`;
}

// ED-NOV-21: same rule as SRV downloads/export/file-name.ts. The name belongs
// to one authenticated owner's export, never to a profile or the editable cover.
export type OwnerFields = Pick<TitlePageValues, "author" | "workType" | "year">;
const size = (text: string) => new TextEncoder().encode(text).length;
const words = (text: string) => text.normalize("NFC").split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean).join("-");
function cut(text: string, room: number) {
  let kept = "";
  for (const point of text) {
    room -= size(point);
    if (room < 0) break;
    kept += point;
  }
  return kept.replace(/-+$/u, "");
}

export function workFileStem(title: string, owner?: OwnerFields | null): string {
  if (!owner || !Number.isSafeInteger(owner.year) || owner.year < 1 || owner.year > 9999 ||
      !Object.hasOwn(pagedHr.workTypes, owner.workType)) return "rad";
  const year = String(owner.year);
  const author = words(owner.author ?? "");
  const subject = words(title);
  const kind = words(pagedHr.workTypes[owner.workType].toLocaleLowerCase("hr"));
  // Reserve the longest extension for both files, then split the rest between author and title.
  const room = 200 - size(".docx") - size(year) - [author, kind, subject].filter(Boolean).length;
  const type = cut(kind, room - 4 * [author, subject].filter(Boolean).length);
  const shared = room - size(type);
  const by = cut(author, shared - Math.min(size(subject), Math.floor(shared / 2)));
  return [by, year, type, cut(subject, shared - size(by))].filter(Boolean).join("_");
}
