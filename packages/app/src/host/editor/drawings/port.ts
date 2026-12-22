// WEB-PRILOG-CRTEZ-VERZIJE: the drawings through the shared client only (createApi). Student: list, new drawing, new
// version; teacher (mentor): list; both: the original file (DWG, DXF, ...) and the preview image of a version. Every
// answer that is not the contract's is "unavailable", never an empty list.
import { createApi, type ApiOperationId, type ApiResult, type Input } from "../../../../../../src/client/api.ts";

import { parseDrawing, parseDrawings, parseVersion, type Drawing, type Version } from "./model";

/** The typed call of the shared client; tests give a fake with the same signature. */
export type Call = <Id extends ApiOperationId>(id: Id, input: Input<Id>) => Promise<ApiResult<Id>>;

export type ListRead =
  | { readonly kind: "ready"; readonly drawings: readonly Drawing[] }
  | { readonly kind: "signedOut" }
  | { readonly kind: "notFound" }
  | { readonly kind: "unavailable" };

export type WriteRefusal = "signedOut" | "alreadySubmitted" | "conflict" | "invalid" | "tooLarge" | "forbidden" | "notFound" | "failed";

export type WriteResult =
  | { readonly kind: "ok"; readonly drawing: Drawing; readonly created: boolean }
  | { readonly kind: "refused"; readonly reason: WriteRefusal };

export type BytesRead =
  | { readonly kind: "ok"; readonly version: Version; readonly base64: string }
  | { readonly kind: "signedOut" }
  | { readonly kind: "notFound" }
  | { readonly kind: "unavailable" };

export type Upload = { readonly fileName: string; readonly contentBase64: string; readonly previewBase64: string | null };

type Answer = { readonly ok: boolean; readonly status: number; readonly code?: string; readonly body?: unknown };

function listRead(answer: Answer): ListRead {
  if (answer.status === 401) return { kind: "signedOut" };
  if (answer.status === 404) return { kind: "notFound" };
  if (!answer.ok || answer.status !== 200) return { kind: "unavailable" };
  const drawings = parseDrawings(answer.body);
  return drawings === null ? { kind: "unavailable" } : { kind: "ready", drawings };
}

function refusal(answer: Answer): WriteRefusal {
  if (answer.status === 401) return "signedOut";
  if (answer.status === 404) return "notFound";
  if (answer.status === 409) return answer.code === "conflict" ? "conflict" : "alreadySubmitted";
  if (answer.status === 413) return "tooLarge";
  if (answer.status === 422 || answer.status === 415 || answer.status === 0) return "invalid";
  if (answer.status === 403) return "forbidden";
  return "failed";
}

function written(answer: Answer): WriteResult {
  if (!answer.ok || answer.status !== 200) return { kind: "refused", reason: refusal(answer) };
  const body = answer.body as { drawing?: unknown; created?: unknown } | undefined;
  const drawing = body === undefined ? null : parseDrawing(body.drawing);
  return drawing === null || typeof body?.created !== "boolean" ? { kind: "refused", reason: "failed" } : { kind: "ok", drawing, created: body.created };
}

const unavailable = <T>(read: () => Promise<T>, fallback: T): Promise<T> => read().catch(() => fallback);

function bytesOf(call: Call, id: "work.work-drawing-file.get" | "work.work-drawing-preview.get") {
  return (versionId: string): Promise<BytesRead> => unavailable(async () => {
    const answer = await call(id, { params: { versionId }, query: undefined, body: undefined } as Input<typeof id>);
    if (answer.status === 401) return { kind: "signedOut" } as const;
    if (answer.status === 404) return { kind: "notFound" } as const;
    if (!answer.ok || answer.status !== 200) return { kind: "unavailable" } as const;
    const body = answer.body as { version?: unknown; contentBase64?: unknown; previewBase64?: unknown };
    const version = parseVersion(body.version);
    const base64 = id === "work.work-drawing-file.get" ? body.contentBase64 : body.previewBase64;
    if (version === null || typeof base64 !== "string") return { kind: "unavailable" } as const;
    return { kind: "ok", version, base64 } as const;
  }, { kind: "unavailable" } as const);
}

export type DrawingsPort = {
  readonly list: (assignmentId: string) => Promise<ListRead>;
  readonly add: (assignmentId: string, title: string, summary: string | null, upload: Upload) => Promise<WriteResult>;
  readonly addVersion: (drawingId: string, expectedVersion: number, summary: string, upload: Upload) => Promise<WriteResult>;
  readonly file: (versionId: string) => Promise<BytesRead>;
  readonly preview: (versionId: string) => Promise<BytesRead>;
};

export type MentorPort = {
  readonly list: (assignmentId: string, studentId: string) => Promise<ListRead>;
  readonly file: (versionId: string) => Promise<BytesRead>;
  readonly preview: (versionId: string) => Promise<BytesRead>;
};

export function drawingsPort(call: Call): DrawingsPort {
  return {
    list: (assignmentId) => unavailable(async () => listRead(await call("student.work-drawings.get",
      { params: { assignmentId }, query: undefined, body: undefined } as Input<"student.work-drawings.get">)), { kind: "unavailable" }),
    add: (assignmentId, title, summary, upload) => unavailable(async () => written(await call("student.work-drawings.post",
      { params: { assignmentId }, query: undefined, body: { title, summary, ...upload } } as Input<"student.work-drawings.post">)), { kind: "refused", reason: "failed" }),
    addVersion: (drawingId, expectedVersion, summary, upload) => unavailable(async () => written(await call("student.work-drawing-versions.post",
      { params: { drawingId }, query: undefined, body: { expectedVersion, summary, ...upload } } as Input<"student.work-drawing-versions.post">)), { kind: "refused", reason: "failed" }),
    file: bytesOf(call, "work.work-drawing-file.get"),
    preview: bytesOf(call, "work.work-drawing-preview.get"),
  };
}

export function mentorPort(call: Call): MentorPort {
  return {
    list: (assignmentId, studentId) => unavailable(async () => listRead(await call("teacher.work-drawings.get",
      { params: { assignmentId, studentId }, query: undefined, body: undefined } as Input<"teacher.work-drawings.get">)), { kind: "unavailable" }),
    file: bytesOf(call, "work.work-drawing-file.get"),
    preview: bytesOf(call, "work.work-drawing-preview.get"),
  };
}

export const liveDrawingsPort = (): DrawingsPort => drawingsPort(createApi());
export const liveMentorPort = (): MentorPort => mentorPort(createApi());
