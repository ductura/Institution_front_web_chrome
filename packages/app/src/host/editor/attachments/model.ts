// WEB-PRILOZI-ISTR: the research attachments of a work (data set, questionnaire, code) as the server's contract gives
// them (student.research-attachments.get, teacher.research-attachments.get), the checks of the form before anything
// is sent, and the file's bytes as standard Base64. The bounds mirror the server's (SRV-PRILOZI-ISTR, file-type.ts and
// description.ts); the server checks everything again and stays the authority. Nothing is ever cut silently: a value
// over a bound is refused with a message, never shortened.

export const KINDS = ["dataset", "questionnaire", "code"] as const;
export type Kind = (typeof KINDS)[number];

export const SUBMISSION_STATES = ["none", "pending", "confirmed"] as const;
export type SubmissionState = (typeof SUBMISSION_STATES)[number];

export const LIMITS = {
  bytes: 10 * 1024 * 1024,
  totalBytes: 200 * 1024 * 1024,
  files: 50,
  fileName: 255,
  title: 300,
  author: 200,
  authors: 20,
  versionLabel: 50,
  description: 2000,
  license: 100,
  minYear: 1900,
  maxYear: 2100,
} as const;

/** The extensions the server accepts (it derives the type from the extension and checks the bytes). */
export const EXTENSIONS = ["csv", "tsv", "txt", "py", "r", "do", "sps", "sql", "md", "json", "pdf", "zip", "xlsx", "ods", "docx"] as const;
export const ACCEPT = EXTENSIONS.map((e) => `.${e}`).join(",");

export type Description = {
  readonly title: string;
  readonly authors: readonly string[];
  readonly year: number | null;
  readonly versionLabel: string | null;
  readonly description: string | null;
  readonly license: string | null;
  readonly includeInSubmission: boolean;
};

export type Attachment = {
  readonly attachmentId: string;
  readonly kind: Kind;
  readonly fileName: string;
  readonly mediaType: string;
  readonly byteSize: number;
  readonly sha256: string;
  readonly version: number;
  readonly description: Description;
  readonly citation: { readonly reference: string; readonly inText: string };
};

export type Package = {
  readonly state: SubmissionState;
  readonly submittedAt: string | null;
  readonly manifestSha256: string | null;
  readonly attachments: readonly Attachment[];
};

export type Listing = { readonly attachments: readonly Attachment[]; readonly submission: Package };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === "string";
const isNullableText = (v: unknown): v is string | null => v === null || typeof v === "string";
const HEX64 = /^[0-9a-f]{64}$/;

function parseDescription(v: unknown): Description | null {
  if (!isObject(v)) return null;
  const { title, authors, year, versionLabel, description, license, includeInSubmission } = v;
  if (!isText(title) || !Array.isArray(authors) || authors.length === 0 || !authors.every(isText)) return null;
  if (!(year === null || (typeof year === "number" && Number.isInteger(year)))) return null;
  if (!isNullableText(versionLabel) || !isNullableText(description) || !isNullableText(license)) return null;
  if (typeof includeInSubmission !== "boolean") return null;
  return { title, authors: [...authors], year, versionLabel, description, license, includeInSubmission };
}

/** One attachment of the contract, or null when the answer is not that shape. */
export function parseAttachment(v: unknown): Attachment | null {
  if (!isObject(v)) return null;
  const { attachmentId, kind, fileName, mediaType, byteSize, sha256, version, citation } = v;
  if (!isText(attachmentId) || !(KINDS as readonly unknown[]).includes(kind) || !isText(fileName) || !isText(mediaType)) return null;
  if (typeof byteSize !== "number" || !Number.isInteger(byteSize) || byteSize < 1) return null;
  if (!isText(sha256) || !HEX64.test(sha256) || typeof version !== "number" || !Number.isInteger(version) || version < 1) return null;
  if (!isObject(citation) || !isText(citation.reference) || !isText(citation.inText)) return null;
  const description = parseDescription(v.description);
  if (description === null) return null;
  return {
    attachmentId, kind: kind as Kind, fileName, mediaType, byteSize, sha256, version, description,
    citation: { reference: citation.reference, inText: citation.inText },
  };
}

function parseList(v: unknown): Attachment[] | null {
  if (!Array.isArray(v)) return null;
  const out: Attachment[] = [];
  for (const item of v) {
    const a = parseAttachment(item);
    if (a === null) return null;
    out.push(a);
  }
  return out;
}

/** The body of the two list routes; null for anything else (shown as "unavailable", never as an empty list). */
export function parseListing(body: unknown): Listing | null {
  if (!isObject(body) || !isObject(body.submission)) return null;
  const attachments = parseList(body.attachments);
  const s = body.submission;
  const packaged = parseList(s.attachments);
  if (attachments === null || packaged === null) return null;
  if (!(SUBMISSION_STATES as readonly unknown[]).includes(s.state) || !isNullableText(s.submittedAt)) return null;
  if (!(s.manifestSha256 === null || (isText(s.manifestSha256) && HEX64.test(s.manifestSha256)))) return null;
  return {
    attachments,
    submission: { state: s.state as SubmissionState, submittedAt: s.submittedAt, manifestSha256: s.manifestSha256, attachments: packaged },
  };
}

/** The sum of the stored files, against the server's 200 MiB per work. */
export const totalBytes = (list: readonly Attachment[]): number => list.reduce((sum, a) => sum + a.byteSize, 0);

/** "512 B", "1,5 KiB", "2,3 MiB" (decimal comma, 1024 steps as the server counts). */
export function sizeHr(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KiB", "MiB", "GiB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1; }
  return `${value.toFixed(1).replace(".", ",")} ${units[unit]}`;
}

export const extensionOf = (name: string): string => {
  const dot = name.lastIndexOf(".");
  return dot < 0 ? "" : name.slice(dot + 1).toLowerCase();
};

const CONTROL = (text: string): boolean => [...text].some((c) => {
  const code = c.codePointAt(0)!;
  return code < 0x20 || (code >= 0x7f && code <= 0x9f);
});
const length = (text: string): number => [...text].length;

export type FileProblem = "noFile" | "emptyFile" | "tooLarge" | "type" | "fileName";

/** What is wrong with the chosen file before it is read, or null. */
export function fileProblem(file: { readonly name: string; readonly size: number } | null): FileProblem | null {
  if (file === null) return "noFile";
  const name = file.name.trim();
  if (name === "" || name === "." || name === ".." || length(name) > LIMITS.fileName || /[\\/]/.test(name) || CONTROL(name)) return "fileName";
  if (!(EXTENSIONS as readonly string[]).includes(extensionOf(name))) return "type";
  if (file.size <= 0) return "emptyFile";
  if (file.size > LIMITS.bytes) return "tooLarge";
  return null;
}

/** The form as typed: authors one per line (a comma belongs to the name: "Horvat, A."). */
export type Draft = {
  readonly title: string;
  readonly authors: string;
  readonly year: string;
  readonly versionLabel: string;
  readonly description: string;
  readonly license: string;
  readonly includeInSubmission: boolean;
};

export type DraftProblem =
  | { readonly field: "title" | "authors" | "author" | "year" | "versionLabel" | "description" | "license" }
  | { readonly field: "tooManyAuthors"; readonly count: number };

export const draftOf = (d: Description | null): Draft => ({
  title: d?.title ?? "",
  authors: d?.authors.join("\n") ?? "",
  year: d?.year === null || d?.year === undefined ? "" : String(d.year),
  versionLabel: d?.versionLabel ?? "",
  description: d?.description ?? "",
  license: d?.license ?? "",
  includeInSubmission: d?.includeInSubmission ?? true,
});

const optional = (text: string, max: number): string | null | undefined => {
  const t = text.trim();
  if (t === "") return null;
  return length(t) <= max && !CONTROL(t) ? t : undefined;
};

/** The description to send, or the first problem. Lines that are blank are no author; any other line is one. */
export function describe(draft: Draft): { readonly ok: true; readonly value: Description } | { readonly ok: false; readonly problem: DraftProblem } {
  const title = draft.title.trim();
  if (title === "" || length(title) > LIMITS.title || CONTROL(title)) return { ok: false, problem: { field: "title" } };
  const authors = draft.authors.split(/\r?\n/).map((a) => a.trim()).filter((a) => a !== "");
  if (authors.length === 0) return { ok: false, problem: { field: "authors" } };
  if (authors.length > LIMITS.authors) return { ok: false, problem: { field: "tooManyAuthors", count: authors.length } };
  if (authors.some((a) => length(a) > LIMITS.author || CONTROL(a))) return { ok: false, problem: { field: "author" } };
  const yearText = draft.year.trim();
  let year: number | null = null;
  if (yearText !== "") {
    if (!/^\d{4}$/.test(yearText)) return { ok: false, problem: { field: "year" } };
    year = Number(yearText);
    if (year < LIMITS.minYear || year > LIMITS.maxYear) return { ok: false, problem: { field: "year" } };
  }
  const versionLabel = optional(draft.versionLabel, LIMITS.versionLabel);
  if (versionLabel === undefined) return { ok: false, problem: { field: "versionLabel" } };
  const description = optional(draft.description, LIMITS.description);
  if (description === undefined) return { ok: false, problem: { field: "description" } };
  const license = optional(draft.license, LIMITS.license);
  if (license === undefined) return { ok: false, problem: { field: "license" } };
  return { ok: true, value: { title, authors, year, versionLabel, description, license, includeInSubmission: draft.includeInSubmission } };
}

/** Standard Base64 of the bytes, in chunks so a 10 MiB file does not overflow the argument list. */
export function base64Of(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** The bytes of standard Base64, or null when it is not. */
export function bytesOf(base64: string): Uint8Array | null {
  try {
    const binary = atob(base64);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

/** Lowercase hex SHA-256 of the bytes, or null where the browser has no digest. */
export async function sha256Hex(bytes: Uint8Array): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (subtle === undefined) return null;
  const digest = new Uint8Array(await subtle.digest("SHA-256", new Uint8Array(bytes)));
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** True while the work's attachments may still change: no submission has fixed the package. */
export const editable = (listing: Listing): boolean => listing.submission.state === "none";
