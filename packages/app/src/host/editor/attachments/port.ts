// WEB-PRILOZI-ISTR: the research attachments through the shared client only (createApi, /api/v1). Five operations of
// the extract: the student's list, upload and new description, the teacher's (mentor's) list, and the file itself.
// Every answer that is not the contract's is "unavailable", never an empty list.
import { createApi, type ApiOperationId, type ApiResult, type Input } from "../../../../../../src/client/api.ts";

import { parseAttachment, parseListing, type Attachment, type Description, type Kind, type Listing } from "./model";

/** The typed call of the shared client; tests give a fake with the same signature. */
export type Call = <Id extends ApiOperationId>(id: Id, input: Input<Id>) => Promise<ApiResult<Id>>;

export type ListRead =
  | { readonly kind: "ready"; readonly listing: Listing }
  | { readonly kind: "signedOut" }
  | { readonly kind: "notFound" }
  | { readonly kind: "unavailable" };

export type WriteRefusal = "signedOut" | "alreadySubmitted" | "conflict" | "invalid" | "tooLarge" | "forbidden" | "notFound" | "failed";

export type WriteResult =
  | { readonly kind: "ok"; readonly attachment: Attachment; readonly created: boolean }
  | { readonly kind: "refused"; readonly reason: WriteRefusal };

export type FileRead =
  | { readonly kind: "ok"; readonly attachment: Attachment; readonly contentBase64: string }
  | { readonly kind: "signedOut" }
  | { readonly kind: "notFound" }
  | { readonly kind: "unavailable" };

type Answer = { readonly ok: boolean; readonly status: number; readonly code?: string; readonly body?: unknown };

function listRead(answer: Answer): ListRead {
  if (answer.status === 401) return { kind: "signedOut" };
  if (answer.status === 404) return { kind: "notFound" };
  if (!answer.ok || answer.status !== 200) return { kind: "unavailable" };
  const listing = parseListing(answer.body);
  return listing === null ? { kind: "unavailable" } : { kind: "ready", listing };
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

function written(answer: Answer, created: (body: Record<string, unknown>) => boolean): WriteResult {
  if (!answer.ok || answer.status !== 200) return { kind: "refused", reason: refusal(answer) };
  const body = answer.body as Record<string, unknown> | undefined;
  const attachment = body === undefined ? null : parseAttachment(body.attachment);
  return attachment === null || body === undefined ? { kind: "refused", reason: "failed" } : { kind: "ok", attachment, created: created(body) };
}

const unavailable = <T>(read: () => Promise<T>, fallback: T): Promise<T> => read().catch(() => fallback);

export type AttachmentsPort = {
  readonly list: (assignmentId: string) => Promise<ListRead>;
  readonly add: (assignmentId: string, file: { readonly kind: Kind; readonly fileName: string; readonly contentBase64: string }, description: Description) => Promise<WriteResult>;
  readonly describe: (attachmentId: string, expectedVersion: number, description: Description) => Promise<WriteResult>;
  readonly file: (attachmentId: string) => Promise<FileRead>;
};

export type MentorPort = {
  readonly list: (assignmentId: string, studentId: string) => Promise<ListRead>;
  readonly file: (attachmentId: string) => Promise<FileRead>;
};

function fileOf(call: Call) {
  return (attachmentId: string): Promise<FileRead> => unavailable(async () => {
    const answer = await call("work.research-attachment.get", { params: { attachmentId }, query: undefined, body: undefined } as Input<"work.research-attachment.get">);
    if (answer.status === 401) return { kind: "signedOut" } as const;
    if (answer.status === 404) return { kind: "notFound" } as const;
    if (!answer.ok || answer.status !== 200) return { kind: "unavailable" } as const;
    const body = answer.body as { attachment?: unknown; contentBase64?: unknown };
    const attachment = parseAttachment(body.attachment);
    if (attachment === null || typeof body.contentBase64 !== "string") return { kind: "unavailable" } as const;
    return { kind: "ok", attachment, contentBase64: body.contentBase64 } as const;
  }, { kind: "unavailable" } as const);
}

export function attachmentsPort(call: Call): AttachmentsPort {
  return {
    list: (assignmentId) => unavailable(async () => listRead(await call("student.research-attachments.get",
      { params: { assignmentId }, query: undefined, body: undefined } as Input<"student.research-attachments.get">)), { kind: "unavailable" }),
    add: (assignmentId, file, description) => unavailable(async () => written(await call("student.research-attachments.post",
      { params: { assignmentId }, query: undefined, body: { ...file, ...description, authors: [...description.authors] } } as Input<"student.research-attachments.post">),
    (body) => body.created !== false), { kind: "refused", reason: "failed" }),
    describe: (attachmentId, expectedVersion, description) => unavailable(async () => written(await call("student.research-attachment.put",
      { params: { attachmentId }, query: undefined, body: { expectedVersion, ...description, authors: [...description.authors] } } as Input<"student.research-attachment.put">),
    () => false), { kind: "refused", reason: "failed" }),
    file: fileOf(call),
  };
}

export function mentorPort(call: Call): MentorPort {
  return {
    list: (assignmentId, studentId) => unavailable(async () => listRead(await call("teacher.research-attachments.get",
      { params: { assignmentId, studentId }, query: undefined, body: undefined } as Input<"teacher.research-attachments.get">)), { kind: "unavailable" }),
    file: fileOf(call),
  };
}

export const liveAttachmentsPort = (): AttachmentsPort => attachmentsPort(createApi());
export const liveMentorPort = (): MentorPort => mentorPort(createApi());
