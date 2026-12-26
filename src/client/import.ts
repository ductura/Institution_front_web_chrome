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

type DocxReviewBody = MigrationOperations["work.imports.preview.post"]["success"]["body"];
/** The read-only review has its own manifest, which must never be confirmed. */
export type DocxReview = Pick<DocxReviewBody, "content" | "omitted">;

type ImportBody = MigrationOperations["work.imports.post"]["success"]["body"];
export type ConfirmedImport = Pick<ImportBody, "importId" | "manifestSha256" | "baseRevision" | "content"> & { documentId: string };

export type ImportPreview = {
  importId: string;
  manifestSha256: string;
  format: ImportFormat;
  fileName: string | null;
  blocks: ImportBlock[];
  words: number;
  expiresAt: string;
  docxReview?: DocxReview;
  /** Unfiltered keyed response, including node IDs and blank blocks. Never taken from the display review. */
  ordinary?: ConfirmedImport;
};
export type ImportRefusalReason = "type" | "tooLarge" | "empty" | "unreadable" | "noTextLayer";

export type PreviewResult =
  | { kind: "preview"; preview: ImportPreview }
  | { kind: "refused"; reason: ImportRefusalReason }
  | { kind: "notAllowed" | "signedOut" | "unavailable" };

export type ConfirmResult =
  | { kind: "confirmed"; eventId: string; confirmedImport?: ConfirmedImport }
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

function eligible(format: ImportFormat, { content, baseRevision }: Pick<ConfirmedImport, "content" | "baseRevision">) {
  return Number.isSafeInteger(baseRevision) && baseRevision >= 0 && content.schemaVersion === 2
    && content.sources?.length === 0 && content.nodes.length > 0
    // The PDF reader emits one plain run per line. Never bind a filtered or formatted preview.
    && (format === "docx" || (format === "pdf" && content.nodes.every(node =>
      node.type === "paragraph" && node.children.length === 1 && node.children[0]?.type === "text"
      && node.children[0].marks.length === 0 && node.children[0].text.trim() !== "")));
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
    if (!result.ok) {
      if (result.status === 401) return { kind: "signedOut" };
      if (result.code === "import_not_allowed") return { kind: "notAllowed" };
      if (result.code === "body_too_large") return { kind: "refused", reason: "tooLarge" };
      if (result.code === "unsupported_media_type") return { kind: "refused", reason: "type" };
      if (result.code === "pdf_no_text_layer") return { kind: "refused", reason: "noTextLayer" };
      if (result.code === "invalid_document") return { kind: "refused", reason: "unreadable" };
      return { kind: "unavailable" };
    }
    const body = result.body;
    if (body.fileFormat !== format) return { kind: "unavailable" };
    const blocks: ImportBlock[] = body.content.nodes.map((node): ImportBlock => {
      const children = node.children.map(({ text, marks }) => ({ type: "text" as const, text, marks: [...marks] }));
      return node.type === "heading" ? { type: "heading", level: node.level, children } : { type: node.type, children };
    }).filter((block) => blockText(block).trim() !== "");
    if (blocks.length === 0) return { kind: "refused", reason: "empty" };
    const { importId, manifestSha256, baseRevision } = body;
    return {
      kind: "preview",
      preview: {
        importId, manifestSha256, format, fileName: body.fileName,
        ...(eligible(format, body)
          ? { ordinary: { documentId, importId, manifestSha256, baseRevision, content: body.content } } : {}),
        blocks, words: countWords(blocks), expiresAt: body.expiresAt,
      },
    };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Additional DOCX structure for display only. Servers without this route still support the text import. */
export async function reviewDocxImport(documentId: string, file: File, api: Api = createApi()): Promise<DocxReview | undefined> {
  try {
    const result = await api("work.imports.preview.post", {
      params: { documentId }, query: undefined, body: { fileBase64: await fileBase64(file), fileName: file.name.slice(0, 1024) },
    });
    if (result.ok && result.status === 200) {
      const { content, omitted } = result.body;
      return { content, omitted };
    }
  } catch {
    // The existing text preview is still usable.
  }
}

/** Idempotent on the server: confirming the same preview again returns the same event. */
export async function confirmImport(documentId: string, preview: ImportPreview, client: Api = createApi()): Promise<ConfirmResult> {
  try {
    const { ordinary, importId, manifestSha256 } = preview;
    const candidate = ordinary?.documentId === documentId
      && ordinary.importId === importId && ordinary.manifestSha256 === manifestSha256 && eligible(preview.format, ordinary)
      ? ordinary : undefined;
    const input = {
      params: { documentId, importId }, query: undefined,
      body: { importId, manifestSha256 },
    };
    let evidence: string | null = null;
    const result = candidate && client.confirmOrdinaryImport
      ? await client.confirmOrdinaryImport(input, { baseRevision: candidate.baseRevision, receive: value => { evidence = value; } })
      : await client("work.imports.confirm.post", input);
    if (!result.ok) {
      if (result.status === 401) return { kind: "signedOut" };
      if (result.code === "import_not_allowed") return { kind: "notAllowed" };
      if (result.code === "import_expired" || result.code === "import_not_found") return { kind: "expired" };
      if (result.code === "import_revision_changed") return { kind: "changed" };
      return { kind: "unavailable" };
    }
    if (result.body.importId !== importId) return { kind: "unavailable" };
    return {
      kind: "confirmed", eventId: result.body.eventId,
      ...(candidate && evidence === `m8-v1:${manifestSha256}` ? { confirmedImport: candidate } : {}),
    };
  } catch {
    return { kind: "unavailable" };
  }
}
