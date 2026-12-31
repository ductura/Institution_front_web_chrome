// LM-E1-WEB: the local export of a work, .docx and the page to print as PDF, with the faculty title page of
// Lekta's templates and the pictures of the work. Everything stays in the browser; the only call it makes is the
// reader of attachments it is given. The server export (PdfExport, work-export.ts) stays for institutions.
import type { AttachmentRead } from "../../../../../../src/client/work-attachments";
import { sha256Hex } from "../attachments/model";
import type { CaptionPlaces } from "../page-format/caption-places";
import type { TexCitations } from "../stem/latex";
import { pdfFileName } from "./contract";
import { buildDocx, type DocxInput, type ExportNote, type LocalImage } from "./local-docx";
import { buildTitlePage, ensureTemplatesHeavy, selectTemplate, type TitlePageInput } from "./local-lekta.mjs";
import { nodesOf, type ExportDocument } from "./local-model";
import { buildPrintHtml } from "./local-print";

export type TitlePageRequest = {
  /** The faculty (Lekta unit id, e.g. "fpzg") and the kind of work ("seminar", "final", "graduate" ...). */
  readonly unitId: string | null;
  readonly level: string;
  readonly fields: TitlePageInput;
};

export type LocalExportInput = {
  readonly doc: ExportDocument;
  readonly title: string;
  readonly citations: TexCitations;
  readonly titlePage?: TitlePageRequest;
  readonly captions?: CaptionPlaces;
  /** The margins of the faculty's verified rule; they hold for the whole work, over the title page template's. */
  readonly marginsCm?: DocxInput["marginsCm"];
  readonly read: (attachmentId: string) => Promise<AttachmentRead>;
};

export type LocalExportFailure = { readonly ok: false; readonly reason: "image" | "signed-out" | "unsupported" | "source" | "unavailable" };
/** The fields the faculty asks for that are still empty, and where the layout of the title page comes from. */
export type TitlePageReport = { readonly missing: readonly string[]; readonly provenance: "official" | "derived" | "generic" };

type Ready = { readonly ok: true; readonly input: DocxInput; readonly report: TitlePageReport | null };

async function prepare(request: LocalExportInput): Promise<Ready | LocalExportFailure> {
  const images = new Map<string, LocalImage>();
  for (const node of nodesOf(request.doc)) {
    if (node.type !== "image" || node.attachmentId === undefined || images.has(node.attachmentId)) continue;
    let got: AttachmentRead;
    try { got = await request.read(node.attachmentId); } catch { return { ok: false, reason: "image" }; }
    if (got.kind !== "ready") return { ok: false, reason: got.kind === "signedOut" ? "signed-out" : "image" };
    // The picture counts only when it is the one the work holds.
    if (got.sha256 !== node.attachmentSha256 || (await sha256Hex(got.bytes)) !== got.sha256) return { ok: false, reason: "image" };
    if (!got.pixelWidth || !got.pixelHeight) return { ok: false, reason: "image" };
    images.set(node.attachmentId, { bytes: got.bytes, mediaType: got.mediaType, pixelWidth: got.pixelWidth, pixelHeight: got.pixelHeight });
  }
  const base = { doc: request.doc, citations: request.citations, images, captions: request.captions, marginsCm: request.marginsCm };
  const page = request.titlePage;
  if (!page) return { ok: true, input: base, report: null };
  try {
    await ensureTemplatesHeavy();
  } catch {
    return { ok: false, reason: "unavailable" };
  }
  const selection = selectTemplate(page.unitId, page.level);
  const cover = "cover" in request.doc ? request.doc.cover : undefined;
  const model = buildTitlePage(
    { title: request.title, study: cover?.study, place: cover?.place, year: /\d{4}/.exec(cover?.date ?? "")?.[0], ...page.fields },
    selection.template ?? undefined,
  );
  return {
    ok: true,
    input: { ...base, titlePage: model, marginsCm: request.marginsCm ?? selection.template?.marginsCm },
    report: { missing: model.missing, provenance: selection.provenance },
  };
}

export const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export async function exportLocalDocx(request: LocalExportInput): Promise<
  | { readonly ok: true; readonly fileName: string; readonly blob: Blob; readonly notes: readonly ExportNote[]; readonly titlePage: TitlePageReport | null }
  | LocalExportFailure
> {
  const ready = await prepare(request);
  if (!ready.ok) return ready;
  const built = await buildDocx(ready.input);
  if (!built.ok) return built;
  return {
    ok: true,
    fileName: pdfFileName(request.title).replace(/\.pdf$/, ".docx"),
    blob: new Blob([new Uint8Array(built.bytes)], { type: DOCX_TYPE }),
    notes: built.notes,
    titlePage: ready.report,
  };
}

/** The page for the browser's print dialog, where "Spremi kao PDF" makes the PDF. */
export async function exportLocalPrint(request: LocalExportInput): Promise<
  | { readonly ok: true; readonly html: string; readonly notes: readonly ExportNote[]; readonly titlePage: TitlePageReport | null }
  | LocalExportFailure
> {
  const ready = await prepare(request);
  if (!ready.ok) return ready;
  const built = await buildPrintHtml(ready.input, request.title);
  return built.ok ? { ...built, titlePage: ready.report } : built;
}
