// ED-20 (NF2-P19, WEB-1801): the student brings in an existing DOCX or PDF.
// The file goes to the server (`work.imports.post`), the server answers a
// preview, and the text enters the work only after the student confirms it
// (`work.imports.confirm.post` with the preview's manifest). Nothing here reads
// the file's text in the browser; the file is only encoded for the request.
// Both calls go through createApi with the generated contract, so an answer
// of an unknown shape is "unavailable", never a partial preview.
import { answerWithKey } from "../../packages/app/src/host/shared/actions/request-key";
import { createApi } from "./api";
import type { MigrationOperations } from "./migration-contract-types.generated";

export type ImportFormat = "docx" | "pdf";
/** The contract's ceiling: 2 MB of file is 2 796 204 characters of base64. */
export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;

type Mark = "bold" | "italic";
export type ImportText = { type: "text"; text: string; marks: Mark[] };
/** One block of the previewed text, as the canonical document (schema 2) names it. */
export type ImportBlock =
  | { type: "paragraph" | "bulletItem" | "quote"; children: ImportText[] }
  | { type: "heading"; level: 1 | 2 | 3; children: ImportText[] };

/** ED-POB-62: the review as document v5 with line breaks too. The only review of a server that also prepares the whole file for confirmation. */
export const DOCX_FILE_REVIEW_ROUTE = "work.imports.review-file.post";
/** ED-POB-62: the whole file, waiting for the student's confirmation. */
export const DOCX_FILE_ROUTE = "work.imports.file.post";
/** ED-POB-34: the review with Zotero and Mendeley citations as citations, and their sources; for a server without the route above. */
export const DOCX_CITED_ROUTE = "work.imports.review-cited.post";
/** The review as document v5: underline, formulas and the markers, numbers and levels of lists; for a server without the route above. */
export const DOCX_REVIEW_ROUTE = "work.imports.review.post";
/** The review as document v4, for a server without either. */
const DOCX_REVIEW_ROUTE_V4 = "work.imports.preview.post";
type DocxReviewBody = MigrationOperations[typeof DOCX_FILE_REVIEW_ROUTE | typeof DOCX_CITED_ROUTE | typeof DOCX_REVIEW_ROUTE | typeof DOCX_REVIEW_ROUTE_V4]["success"]["body"];
/** The read-only review has its own manifest, which must never be confirmed. */
export type DocxReview = Pick<DocxReviewBody, "content" | "omitted"> & {
  traces?: DocxReviewBody["traces"];
  /** Formatting of the file the content does not carry. `kind` is an open list; no field from an older server says nothing either way. */
  formattingOmitted?: { kind: string; count: number }[];
  /** The server of this review can also prepare the whole file for confirmation. */
  whole?: true;
};

type WholeBody = MigrationOperations[typeof DOCX_FILE_ROUTE]["success"]["body"];
/** ED-POB-62: a DOCX the server prepared whole; only its own importId and manifest confirm it. */
export type WholeImport = Pick<WholeBody, "importId" | "manifestSha256" | "content" | "omitted"> & { comments: NonNullable<WholeBody["comments"]> };
export type WholeResult =
  | { kind: "prepared"; whole: WholeImport }
  | { kind: "refused"; reason: ImportRefusalReason }
  /** `missing`: a server without the route. */
  | { kind: "missing" | "notAllowed" | "signedOut" | "unavailable" };

export type ImportPreview = {
  /** Counts for display only, never part of the confirmation or the inserted text. */
  traces?: DocxReviewBody["traces"];
  importId: string;
  manifestSha256: string;
  format: ImportFormat;
  fileName: string | null;
  blocks: ImportBlock[];
  words: number;
  expiresAt: string;
  /** ED-POB-169: the mentor's Word comments. The server keeps none of them and they are never part of the text. */
  comments?: ImportComment[];
  commentsUnread?: CommentsUnread[];
};
/** `block` is the index in `blocks`, or null when the comment has no place there (header, footnote). */
export type ImportComment = { block: number | null; quote: string | null; text: string; shortened: boolean };
export type CommentsUnread = { reason: "empty" | "limit" | "reply" | "resolved"; count: number };
export type ImportRefusalReason = "type" | "tooLarge" | "empty" | "unreadable" | "noTextLayer";

export type PreviewResult =
  | { kind: "preview"; preview: ImportPreview }
  | { kind: "refused"; reason: ImportRefusalReason }
  | { kind: "notAllowed" | "signedOut" | "unavailable" };

export type ConfirmResult =
  | { kind: "confirmed"; eventId: string }
  | { kind: "notAllowed" | "signedOut" | "expired" | "changed" | "unavailable" };

type Api = ReturnType<typeof createApi>;

export function importFormatOf(file: { name: string }): ImportFormat | null {
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase();
  return extension === "docx" || extension === "pdf" ? extension : null;
}

export const blockText = (block: ImportBlock) => block.children.map((child) => child.text).join("");

export const countWords = (blocks: readonly ImportBlock[]) =>
  blocks.reduce((sum, block) => sum + (blockText(block).match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu)?.length ?? 0), 0);

/** The file as base64, in chunks so a 2 MB file does not overflow the argument list. */
export async function fileBase64(file: Blob): Promise<string> {
  const buffer = typeof file.arrayBuffer === "function" ? await file.arrayBuffer() : await new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

function refusalOf({ status, code }: { status: number; code?: string }): Exclude<PreviewResult, { kind: "preview" }> {
  if (status === 401) return { kind: "signedOut" };
  if (code === "import_not_allowed") return { kind: "notAllowed" };
  if (code === "body_too_large") return { kind: "refused", reason: "tooLarge" };
  if (code === "unsupported_media_type") return { kind: "refused", reason: "type" };
  if (code === "pdf_no_text_layer") return { kind: "refused", reason: "noTextLayer" };
  if (code === "invalid_document") return { kind: "refused", reason: "unreadable" };
  return { kind: "unavailable" };
}

export async function previewImport(documentId: string, file: File, api: Api = createApi()): Promise<PreviewResult> {
  const format = importFormatOf(file);
  if (!format) return { kind: "refused", reason: "type" };
  if (file.size === 0) return { kind: "refused", reason: "empty" };
  if (file.size > IMPORT_MAX_BYTES) return { kind: "refused", reason: "tooLarge" };
  try {
    const content = { fileBase64: await fileBase64(file), fileName: file.name.slice(0, 1024) };
    // ARH-S9b: the same file after a lost answer goes with the same key, so it is not brought in twice.
    const result = await answerWithKey(`work.imports.post:${documentId}`, content,
      (requestKey) => api("work.imports.post", { params: { documentId }, query: undefined, body: { ...content, requestKey } }),
      { expected: (answer) => answer.body.fileFormat === format });
    if (!result.ok) return refusalOf(result);
    const body = result.body;
    if (body.fileFormat !== format) return { kind: "unavailable" };
    const nodes = body.content.nodes.filter((node) => node.children.some(({ text }) => text.trim() !== ""));
    const blocks: ImportBlock[] = nodes.map((node): ImportBlock => {
      const children = node.children.map(({ text, marks }) => ({ type: "text" as const, text, marks: [...marks] }));
      return node.type === "heading" ? { type: "heading", level: node.level, children } : { type: node.type, children };
    });
    const comments = (body.comments ?? []).map(({ nodeId, quote, text, shortened }): ImportComment => {
      const block = nodes.findIndex((node) => node.id === nodeId);
      return { block: block < 0 ? null : block, quote, text, shortened };
    });
    if (blocks.length === 0) return { kind: "refused", reason: "empty" };
    return {
      kind: "preview",
      preview: {
        importId: body.importId, manifestSha256: body.manifestSha256, format, fileName: body.fileName,
        blocks, words: countWords(blocks), expiresAt: body.expiresAt,
        ...(format === "docx" && body.traces?.length && { traces: body.traces }),
        ...(comments.length && { comments }),
        ...(body.commentsUnread?.length && { commentsUnread: body.commentsUnread.map(({ reason, count }) => ({ reason, count })) }),
      },
    };
  } catch {
    return { kind: "unavailable" };
  }
}

/**
 * Additional DOCX structure: for display, and for its citations. A server without a route is asked for the next older review. It says so with
 * the same 404 `not_found` as for a work it does not show, but the review follows an import of this very work, so here
 * the 404 is the route. Any other failure is no review: a second request would hide it.
 */
export async function reviewDocxImport(documentId: string, file: File, api: Api = createApi()): Promise<DocxReview | undefined> {
  try {
    const input = { params: { documentId }, query: undefined, body: { fileBase64: await fileBase64(file), fileName: file.name.slice(0, 1024) } };
    const missing = (answer: { ok: boolean; status: number; code?: string }) => !answer.ok && answer.status === 404 && answer.code === "not_found";
    const whole = await api(DOCX_FILE_REVIEW_ROUTE, input);
    const cited = missing(whole) ? await api(DOCX_CITED_ROUTE, input) : whole;
    const lists = missing(cited) ? await api(DOCX_REVIEW_ROUTE, input) : cited;
    const result = missing(lists) ? await api(DOCX_REVIEW_ROUTE_V4, input) : lists;
    if (result.ok && result.status === 200) {
      const { content, omitted, traces } = result.body;
      return { content, omitted, ...(traces?.length && { traces }), ...("formattingOmitted" in result.body && { formattingOmitted: result.body.formattingOmitted }), ...(whole.ok && { whole: true as const }) };
    }
  } catch {
    // The existing text preview is still usable.
  }
}

/**
 * ED-POB-62: the whole file, its pictures stored as attachments of the work, waiting for `confirmImport`. Asked for only once the
 * student has confirmed the preview. `citations: false` leaves the citations of the file as text. The 404 is the route, as above.
 */
export async function prepareDocxImport(documentId: string, file: File, citations: boolean, api: Api = createApi()): Promise<WholeResult> {
  try {
    const content = { fileBase64: await fileBase64(file), fileName: file.name.slice(0, 1024), citations };
    const result = await answerWithKey(`${DOCX_FILE_ROUTE}:${documentId}`, content,
      (requestKey) => api(DOCX_FILE_ROUTE, { params: { documentId }, query: undefined, body: { ...content, requestKey } }));
    if (!result.ok) return result.status === 404 && result.code === "not_found" ? { kind: "missing" } : refusalOf(result);
    const { importId, manifestSha256, content: whole, omitted, comments = [] } = result.body;
    return { kind: "prepared", whole: { importId, manifestSha256, content: whole, omitted, comments } };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Idempotent on the server: confirming the same preview again returns the same event. */
export async function confirmImport(documentId: string, preview: Pick<ImportPreview, "importId" | "manifestSha256">, api: Api = createApi()): Promise<ConfirmResult> {
  try {
    const result = await api("work.imports.confirm.post", {
      params: { documentId, importId: preview.importId }, query: undefined,
      body: { importId: preview.importId, manifestSha256: preview.manifestSha256 },
    });
    if (!result.ok) {
      if (result.status === 401) return { kind: "signedOut" };
      if (result.code === "import_not_allowed") return { kind: "notAllowed" };
      if (result.code === "import_expired" || result.code === "import_not_found") return { kind: "expired" };
      if (result.code === "import_revision_changed") return { kind: "changed" };
      return { kind: "unavailable" };
    }
    if (result.body.importId !== preview.importId) return { kind: "unavailable" };
    return { kind: "confirmed", eventId: result.body.eventId };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Explicit opt-in only. This endpoint stores attachments, never confirms the import. */
export async function collectDocxImages(documentId:string, file:File, api:Api=createApi()) {
  const answer=await api("work.imports.preview-lists.post",{
    params:{documentId},query:undefined,body:{fileBase64:await fileBase64(file),fileName:file.name.slice(0,1024)}
  });
  if(!answer.ok) throw new Error(answer.code);
  const nodes=answer.body.content.nodes;
  return {images:nodes.filter(n=>n.type==="image").length,
    items:nodes.filter(n=>n.type==="orderedItem"||n.type==="bulletItem").length};
}
