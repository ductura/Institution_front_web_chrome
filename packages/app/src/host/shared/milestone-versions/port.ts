// PROC-KT-WEB (PROC-KT-SRV, Ustav C-14, C-45): the versions of a stage that the student brings in from a .docx or .odt
// file. Five routes of the generated contract, only through the shared client: upload (a preview, nothing kept yet),
// confirm, share with the teacher, the list and the comparison of two versions. Nothing here names a file, counts,
// scores or marks anything (C-6, C-7, C-8); the student and the teacher read the same list (C-4).
import type { ApiResult, createApi } from "@/client/api";
import { fileBase64, IMPORT_MAX_BYTES } from "../../../../../../src/client/import";
import { answerWithKey } from "../actions/request-key";
import { writeOutcome } from "../actions/write-outcome";

export type Call = ReturnType<typeof createApi>;

type Ok<Id extends Parameters<Call>[0]> = Extract<ApiResult<Id>, { ok: true }>["body"];
export type StageVersion = Ok<"work.milestone-versions.get">["versions"][number];
export type VersionFormat = StageVersion["fileFormat"];
export type VersionComparison = Ok<"work.milestone-versions.compare.get">;
type Node = Ok<"work.milestone-versions.post">["content"]["nodes"][number];
/** PROC-META-WEB: the technical facts the imported file itself states about itself (Ustav v1.13 t. 1). Every field may be absent. */
export type FileFacts = Ok<"work.milestone-versions.file-facts.get">["facts"];

/** One paragraph of the preview, as plain text: the preview is read, not edited. */
export type PreviewBlock = { readonly heading: boolean; readonly text: string };
export type VersionPreview = {
  readonly versionId: string;
  readonly milestoneId: string;
  readonly contentSha256: string;
  readonly fileFormat: VersionFormat;
  readonly blocks: readonly PreviewBlock[];
};

export type VersionsRead =
  | { readonly kind: "ready"; readonly versions: readonly StageVersion[] }
  | { readonly kind: "signedOut" | "unavailable" };

export type UploadResult =
  | { readonly kind: "preview"; readonly preview: VersionPreview }
  /** "unknown": the answer was lost, so the server may have taken the file in; the same file goes again with the same key. */
  | { readonly kind: "type" | "tooLarge" | "empty" | "unreadable" | "notAllowed" | "signedOut" | "unavailable" | "unknown" };

export type WriteResult =
  | { readonly kind: "done" }
  | { readonly kind: "expired" | "notAllowed" | "signedOut" | "unavailable" };

export type CompareRead =
  | { readonly kind: "ready"; readonly comparison: VersionComparison }
  | { readonly kind: "signedOut" | "unavailable" };

const NONE = { query: undefined, body: undefined } as const;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export function formatOf(file: { name: string }): VersionFormat | null {
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase();
  return extension === "docx" || extension === "odt" ? extension : null;
}

const textOf = (node: Node) => node.children.map((child) => child.text).join("");

export async function readVersions(call: Call, documentId: string): Promise<VersionsRead> {
  try {
    const result = await call("work.milestone-versions.get", { params: { documentId }, ...NONE });
    if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
    return { kind: "ready", versions: result.body.versions };
  } catch {
    return { kind: "unavailable" };
  }
}

/** The server reads the file and answers a preview; the version counts only after confirmVersion. The file name is never sent. */
export async function uploadVersion(call: Call, documentId: string, milestoneId: string, file: File): Promise<UploadResult> {
  const format = formatOf(file);
  if (format === null) return { kind: "type" };
  if (file.size === 0) return { kind: "empty" };
  if (file.size > IMPORT_MAX_BYTES) return { kind: "tooLarge" };
  let content: { fileBase64: string };
  try {
    content = { fileBase64: await fileBase64(file) };
  } catch {
    // The file could not be read here: nothing was sent.
    return { kind: "unavailable" };
  }
  try {
    // ARH-S9b: the same file picked again after a lost answer goes with the same key, so it is not taken in twice.
    const result = await answerWithKey(`work.milestone-versions.post:${documentId}:${milestoneId}`, content, (requestKey) =>
      call("work.milestone-versions.post", { params: { documentId, milestoneId }, query: undefined, body: { ...content, requestKey } }),
    { expected: ({ body }) => same(body.milestoneId, milestoneId) });
    if (!result.ok) {
      if (result.status === 401) return { kind: "signedOut" };
      if (result.code === "import_not_allowed") return { kind: "notAllowed" };
      if (result.code === "body_too_large") return { kind: "tooLarge" };
      if (result.code === "invalid_document") return { kind: "unreadable" };
      if (result.code === "unsupported_media_type") return { kind: "type" };
      return { kind: writeOutcome(result).kind === "unconfirmed" ? "unknown" : "unavailable" };
    }
    const body = result.body;
    if (!same(body.milestoneId, milestoneId)) return { kind: "unknown" };
    // The server read the file as the other format (an .odt renamed .docx): trying again changes nothing.
    if (body.fileFormat !== format) return { kind: "type" };
    const blocks = body.content.nodes
      .map((node) => ({ heading: node.type === "heading", text: textOf(node) }))
      .filter((block) => block.text.trim() !== "");
    if (blocks.length === 0) return { kind: "empty" };
    return {
      kind: "preview",
      preview: { versionId: body.versionId, milestoneId: body.milestoneId, contentSha256: body.contentSha256, fileFormat: format, blocks },
    };
  } catch {
    return { kind: "unknown" };
  }
}

/** Idempotent on the server: confirming the same preview again answers the same version. */
export async function confirmVersion(call: Call, documentId: string, preview: VersionPreview): Promise<WriteResult> {
  try {
    const result = await call("work.milestone-versions.confirm.post", {
      params: { documentId, milestoneId: preview.milestoneId, versionId: preview.versionId }, query: undefined,
      body: { contentSha256: preview.contentSha256 },
    });
    if (!result.ok) {
      if (result.status === 401) return { kind: "signedOut" };
      if (result.code === "import_not_allowed") return { kind: "notAllowed" };
      if (result.code === "import_expired" || result.code === "import_not_found" || result.code === "import_manifest_mismatch") {
        return { kind: "expired" };
      }
      return { kind: "unavailable" };
    }
    return same(result.body.versionId, preview.versionId) ? { kind: "done" } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Sharing cannot be taken back; repeating it is harmless (idempotent). */
export async function shareVersion(call: Call, documentId: string, version: StageVersion): Promise<WriteResult> {
  try {
    const result = await call("work.milestone-versions.share.post", {
      params: { documentId, milestoneId: version.milestoneId, versionId: version.versionId }, query: undefined, body: {},
    });
    if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
    return same(result.body.versionId, version.versionId) ? { kind: "done" } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

/** Read only on an explicit request: never prefetched. */
export async function compareVersions(call: Call, documentId: string, from: string, to: string): Promise<CompareRead> {
  if (same(from, to)) return { kind: "unavailable" };
  try {
    const result = await call("work.milestone-versions.compare.get", { params: { documentId }, query: { from, to }, body: undefined });
    // The contract gives 503 only `unavailable`, with no code of its own for a comparison that is too large.
    if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
    if (!same(result.body.from, from) || !same(result.body.to, to)) return { kind: "unavailable" };
    return { kind: "ready", comparison: result.body };
  } catch {
    return { kind: "unavailable" };
  }
}

export type FactsRead =
  | { readonly kind: "ready"; readonly facts: FileFacts }
  | { readonly kind: "notFound" | "signedOut" | "unavailable" };

/** Read only when the student or the teacher opens the section of one version: never prefetched, never kept elsewhere. */
export async function readFileFacts(call: Call, documentId: string, versionId: string): Promise<FactsRead> {
  try {
    const result = await call("work.milestone-versions.file-facts.get", { params: { documentId, versionId }, ...NONE });
    if (!result.ok) {
      if (result.status === 401) return { kind: "signedOut" };
      return { kind: result.status === 404 ? "notFound" : "unavailable" };
    }
    // The answer must be about the version that was asked for, and about what the file states, not what the server worked out.
    if (!same(result.body.versionId, versionId) || result.body.statedBy !== "file") return { kind: "unavailable" };
    return { kind: "ready", facts: result.body.facts };
  } catch {
    return { kind: "unavailable" };
  }
}

/** The versions of one stage, newest first (the server's order). */
export const versionsOf = (versions: readonly StageVersion[], milestoneId: string) =>
  versions.filter((version) => same(version.milestoneId, milestoneId));
