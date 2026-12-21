// WEB-V14-SHEET-SUBMIT: the teacher's reads of a spreadsheet work, only through the generated client:
// work.versions.get (newest revision) and work.version.get (its canonical document and `workKind`). Nothing is
// written. Somebody else's work is 404 on the server and "notFound" here, never an empty sheet or a text work.
import { readLatestKind, type LatestKind } from "../latest-kind";
import { createApi, type ApiResult } from "../../../../../../../src/client/api.ts";
import { canonicalSheetDocument, validateSheetDocument, type SheetDocument } from "../../../../../../editor-core/src/sheet/index.ts";

type Call = ReturnType<typeof createApi>;

export type SheetRead =
  | { readonly kind: "sheet"; readonly revision: number; readonly document: SheetDocument; readonly revisions?: readonly number[]; readonly more?: boolean }
  // "unknown": the kind of the work could not be established; the existing page stays (it reads on its own).
  // "unavailable"/"invalid": the work is known to be a spreadsheet but its document cannot be shown.
  | { readonly kind: "text" | "signedOut" | "notFound" | "unknown" | "unavailable" | "invalid" };

const failure = (status: number): SheetRead => ({ kind: status === 401 ? "signedOut" : status === 404 ? "notFound" : "unknown" });

export async function readSheetReview(documentId: string, call: Call = createApi()): Promise<SheetRead> {
  return sheetFromLatest(await readLatestKind(documentId, call));
}

export function sheetFromLatest(result: LatestKind): SheetRead {
  if (result.kind === "failed") return failure(result.status);
  if (result.kind === "empty") return { kind: "text" };
  if (result.kind === "invalid") return { kind: "invalid" };
  const sheet = sheetAt(result.latest, result.body);
  if (sheet.kind !== "sheet") return sheet;
  const revisions = [...new Set(result.versions.map(v => v.revision))].sort((a, b) => a - b);
  return { ...sheet, revisions, more: result.more };
}

export async function readSheetRevision(documentId: string, revision: number, call: Call = createApi()): Promise<SheetRead> {
  if (!Number.isSafeInteger(revision) || revision < 0) return { kind: "invalid" };
  try {
    const one = await call("work.version.get", { params: { documentId, revision: String(revision) }, query: {}, body: undefined });
    if (!one.ok) return failure(one.status);
    return sheetAt(revision, one.body);
  } catch {
    return { kind: "unknown" };
  }
}

function sheetAt(revision: number, body: Extract<ApiResult<"work.version.get">, { ok: true }>["body"]): SheetRead {
  if (!("document" in body)) return { kind: "unknown" };
  if (body.workKind !== "spreadsheet") return { kind: "text" };
  if (body.revision !== revision) return { kind: "unavailable" };
  let parsed: unknown;
  try { parsed = JSON.parse(body.document); } catch { return { kind: "invalid" }; }
  const checked = validateSheetDocument(parsed);
  // Only the exact canonical bytes of a valid sheet are shown.
  return checked.ok && canonicalSheetDocument(checked.value) === body.document
    ? { kind: "sheet", revision, document: checked.value } : { kind: "invalid" };
}
