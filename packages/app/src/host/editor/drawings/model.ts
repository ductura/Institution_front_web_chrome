// WEB-PRILOG-CRTEZ-VERZIJE: the drawings of a work and their versions as the server's contract gives them
// (student.work-drawings.get, teacher.work-drawings.get), and the checks of the form before anything is sent. The
// bounds mirror the contract's; the server checks everything again and stays the authority. Nothing is cut silently.
export { base64Of, bytesOf, sha256Hex, sizeHr } from "../attachments/model";

/** The contract's bounds: 16 MiB per file, 8 MiB per separate picture, 512 KiB per SVG in either place. */
export const LIMITS = { bytes: 16 * 1024 * 1024, previewBytes: 8 * 1024 * 1024, svgBytes: 512 * 1024, versions: 100, title: 200, summary: 500, fileName: 255 } as const;

export const FILE_TYPES = { dwg: "image/vnd.dwg", dxf: "image/vnd.dxf", svg: "image/svg+xml", pdf: "application/pdf", png: "image/png" } as const;
export const PREVIEW_TYPES = { svg: "image/svg+xml", pdf: "application/pdf", png: "image/png" } as const;
export const ACCEPT = Object.keys(FILE_TYPES).map((e) => `.${e}`).join(",");
export const PREVIEW_ACCEPT = Object.keys(PREVIEW_TYPES).map((e) => `.${e}`).join(",");

export type FileMedia = (typeof FILE_TYPES)[keyof typeof FILE_TYPES];
export type PreviewMedia = (typeof PREVIEW_TYPES)[keyof typeof PREVIEW_TYPES];

export type Version = {
  readonly versionId: string;
  readonly version: number;
  readonly summary: string | null;
  readonly authorId: string;
  readonly createdAt: string;
  readonly file: { readonly fileName: string; readonly mediaType: FileMedia; readonly byteSize: number; readonly sha256: string };
  readonly preview: { readonly mediaType: PreviewMedia; readonly byteSize: number; readonly sha256: string; readonly sameAsFile: boolean };
};

export type Drawing = { readonly drawingId: string; readonly title: string; readonly createdAt: string; readonly versions: readonly Version[] };

const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const isInt = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length >= 1 && v.length <= max;
const isDate = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));
const oneOf = <T extends string>(values: readonly T[], v: unknown): v is T => typeof v === "string" && (values as readonly string[]).includes(v);

export function parseVersion(v: unknown): Version | null {
  if (!isObject(v) || !isObject(v.file) || !isObject(v.preview)) return null;
  const { file, preview } = v;
  if (!isUuid(v.versionId) || !isInt(v.version, 1, LIMITS.versions) || !isUuid(v.authorId) || !isDate(v.createdAt)) return null;
  if (!(v.summary === null || isText(v.summary, LIMITS.summary))) return null;
  if (!isText(file.fileName, LIMITS.fileName) || !oneOf(Object.values(FILE_TYPES), file.mediaType) || !isInt(file.byteSize, 1, LIMITS.bytes)
    || typeof file.sha256 !== "string" || !HEX64.test(file.sha256)) return null;
  if (!oneOf(Object.values(PREVIEW_TYPES), preview.mediaType) || !isInt(preview.byteSize, 1, LIMITS.bytes)
    || typeof preview.sha256 !== "string" || !HEX64.test(preview.sha256) || typeof preview.sameAsFile !== "boolean") return null;
  return {
    versionId: v.versionId, version: v.version, summary: v.summary, authorId: v.authorId, createdAt: v.createdAt,
    file: { fileName: file.fileName, mediaType: file.mediaType, byteSize: file.byteSize, sha256: file.sha256 },
    preview: { mediaType: preview.mediaType, byteSize: preview.byteSize, sha256: preview.sha256, sameAsFile: preview.sameAsFile },
  };
}

/** One drawing; null when anything is off the contract (never a half-read drawing). */
export function parseDrawing(v: unknown): Drawing | null {
  if (!isObject(v) || !isUuid(v.drawingId) || !isText(v.title, LIMITS.title) || !isDate(v.createdAt)) return null;
  if (!Array.isArray(v.versions) || v.versions.length < 1 || v.versions.length > LIMITS.versions) return null;
  const versions = v.versions.map(parseVersion);
  if (versions.some((x) => x === null)) return null;
  return { drawingId: v.drawingId, title: v.title, createdAt: v.createdAt, versions: versions as Version[] };
}

/** The list answer; null when anything is off the contract. */
export function parseDrawings(body: unknown): readonly Drawing[] | null {
  if (!isObject(body) || !Array.isArray(body.drawings) || body.drawings.length > 50) return null;
  const drawings = body.drawings.map(parseDrawing);
  return drawings.some((d) => d === null) ? null : (drawings as Drawing[]);
}

/** The newest version (the list is oldest first, but the number decides, not the position). */
export const latest = (d: Drawing): Version => d.versions.reduce((a, b) => (b.version > a.version ? b : a));

export const extensionOf = (name: string): string => {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
};

/** A DWG or DXF is always sent with a picture; a PDF, PNG or SVG is its own picture and takes none (the server answers 422 otherwise). */
export const needsPreview = (fileName: string): boolean => ["dwg", "dxf"].includes(extensionOf(fileName.trim()));

export type FileProblem = "noFile" | "emptyFile" | "tooLarge" | "svgTooLarge" | "type" | "fileName";

function check(file: { readonly name: string; readonly size: number } | null, types: Record<string, string>, bytes: number): FileProblem | null {
  if (file === null) return "noFile";
  const name = file.name.trim();
  if (name === "" || name === "." || name === ".." || name.length > LIMITS.fileName || /[\\/]/.test(name) || /[\u0000-\u001f\u007f]/.test(name)) return "fileName";
  if (!(extensionOf(name) in types)) return "type";
  if (file.size === 0) return "emptyFile";
  if (extensionOf(name) === "svg" && file.size > LIMITS.svgBytes) return "svgTooLarge";
  return file.size > bytes ? "tooLarge" : null;
}

export const fileProblem = (file: { readonly name: string; readonly size: number } | null): FileProblem | null => check(file, FILE_TYPES, LIMITS.bytes);
export const previewProblem = (file: { readonly name: string; readonly size: number } | null): FileProblem | null => check(file, PREVIEW_TYPES, LIMITS.previewBytes);

export type FormProblem = "title" | "titleLong" | "summary" | "summaryLong";

/** The title (new drawing) and the note of the version, trimmed; an empty note is null for a new drawing, required for a version. */
export function describe(input: { readonly title: string | null; readonly summary: string; readonly summaryRequired: boolean }):
  { readonly ok: true; readonly title: string | null; readonly summary: string | null } | { readonly ok: false; readonly problem: FormProblem } {
  const summary = input.summary.trim();
  if (input.title !== null) {
    const title = input.title.trim();
    if (title.length === 0) return { ok: false, problem: "title" };
    if (title.length > LIMITS.title) return { ok: false, problem: "titleLong" };
  }
  if (summary.length > LIMITS.summary) return { ok: false, problem: "summaryLong" };
  if (summary.length === 0 && input.summaryRequired) return { ok: false, problem: "summary" };
  return { ok: true, title: input.title === null ? null : input.title.trim(), summary: summary.length === 0 ? null : summary };
}

/** The version a new one is based on (sent as expectedVersion; the server answers 409 conflict when it moved on). */
export const nextVersion = (d: Drawing): number => latest(d).version;
