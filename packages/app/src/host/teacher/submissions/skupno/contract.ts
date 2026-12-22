// NF-N-SKUPNO-WEB: the three bulk actions of the teacher over a selection. Server operations (contract extract):
//   teacher.deadline-extension-some.post  { scope: "some", requestKey, studentIds, dueAt, reasonId }
//   teacher.returns-for-revision.post     { requestKey, documentIds, expectedSubmissionIds, comment, revisionDueAt }
//   teacher.comments-publish.post         { requestKey, documentIds, expectedSubmissionIds }
// ARH-C1: "return" and "publish" name, work by work, the submission the teacher was shown (null: none was handed in).
// One that has changed refuses the whole request (409) and nothing is done.
// Each answers 200 with one item per id, in the order asked: done, or skipped with a reason. A state is shown only
// from such an answer (B-6): an answer that does not name every id asked, in order, proves nothing and reads as
// "nepoznato". The same requestKey is sent again on a retry, so a repeated send does not repeat the action.
import migrationContracts from "../../../../../../../src/client/migration-contracts.generated.json" with { type: "json" };
import { matchesSchema, type Schema } from "../../../../../../../src/client/schema-check";
import type { Input } from "@/client/api";
import type { ApiCall } from "../../../shared/api-call";

export type SkupnoOp = "extend" | "return" | "publish";
export const SKUPNO_REASONS = ["justified", "technical", "agreement"] as const;
export type SkupnoReason = (typeof SKUPNO_REASONS)[number];
/** The most the server takes in one call. */
export const SKUPNO_MAX = 200;
export const COMMENT_MAX = 2000;

const ROUTES = {
  extend: "teacher.deadline-extension-some.post",
  return: "teacher.returns-for-revision.post",
  publish: "teacher.comments-publish.post",
} as const;

export type SkupnoCall = ApiCall<(typeof ROUTES)[SkupnoOp] | "teacher.assignment-submission-ids.post">;

/** What the teacher asked for; `ids` are student ids for "extend" and work ids for the other two. */
export type SkupnoRequest =
  | { readonly op: "extend"; readonly assignmentId: string; readonly requestKey: string; readonly ids: readonly string[]; readonly dueAt: string; readonly reasonId: SkupnoReason }
  | { readonly op: "return"; readonly assignmentId: string; readonly requestKey: string; readonly ids: readonly string[]; readonly expectedSubmissionIds: readonly (string | null)[]; readonly comment: string; readonly revisionDueAt: string }
  | { readonly op: "publish"; readonly assignmentId: string; readonly requestKey: string; readonly ids: readonly string[]; readonly expectedSubmissionIds: readonly (string | null)[] };

export type SkippedReason = "not_later" | "not_submitted" | "no_drafts";
export type ItemResult =
  | { readonly id: string; readonly outcome: "done"; readonly published?: number }
  | { readonly id: string; readonly outcome: "skipped"; readonly reason: SkippedReason };

export type SkupnoOutcome =
  | { readonly kind: "odgovor"; readonly items: readonly ItemResult[] }
  | { readonly kind: "session-expired" }
  | { readonly kind: "greska"; readonly code: "not_found" | "invalid" | "conflict" }
  /** 408, 503, a broken connection, any answer that does not prove the action: it may have been done. */
  | { readonly kind: "nepoznato" };

const UNKNOWN = { kind: "nepoznato" } as const;
const UUID = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const schemaOf = (op: SkupnoOp): Schema =>
  (migrationContracts[ROUTES[op]].responses["200"].content["application/json"].schema as Schema);

/** The id each item of an answer is about (studentId or documentId). */
const idOf = (item: Record<string, unknown>, op: SkupnoOp): string => String(op === "extend" ? item.studentId : item.documentId);

type ExtendBody = Input<typeof ROUTES.extend>["body"];
type ReturnBody = Input<typeof ROUTES.return>["body"];
type PublishBody = Input<typeof ROUTES.publish>["body"];

/** The body of a request, or null when it cannot be sent as it stands. */
export function bodyOf(request: SkupnoRequest): ExtendBody | ReturnBody | PublishBody | null {
  const { ids, requestKey } = request;
  if (!UUID.test(requestKey) || ids.length < 1 || ids.length > SKUPNO_MAX || new Set(ids).size !== ids.length) return null;
  if (request.op === "extend") {
    if (!INSTANT.test(request.dueAt) || !(SKUPNO_REASONS as readonly string[]).includes(request.reasonId)) return null;
    if (!ids.every((id) => UUID.test(id))) return null;
    return { scope: "some", requestKey, studentIds: [...ids], dueAt: request.dueAt, reasonId: request.reasonId };
  }
  const targets = request.expectedSubmissionIds;
  if (!Array.isArray(targets) || targets.length !== ids.length || Array.from(targets).some((id) =>
    id !== null && (typeof id !== "string" || !UUID.test(id) || id !== id.toLowerCase()))) return null;
  if (request.op === "return") {
    const comment = request.comment.trim();
    if (comment.length < 1 || comment.length > COMMENT_MAX || Number.isNaN(Date.parse(request.revisionDueAt))) return null;
    return { requestKey, documentIds: [...ids], expectedSubmissionIds: [...targets], comment, revisionDueAt: request.revisionDueAt };
  }
  return { requestKey, documentIds: [...ids], expectedSubmissionIds: [...targets] };
}

/** Success only from a 200 answer that names every id asked, in the order asked (B-6). */
function parse(request: SkupnoRequest, body: unknown): readonly ItemResult[] | null {
  if (!matchesSchema(schemaOf(request.op), body)) return null;
  const items = (body as { items: Record<string, unknown>[] }).items;
  if (items.length !== request.ids.length) return null;
  const parsed: ItemResult[] = [];
  for (const [i, item] of items.entries()) {
    const id = idOf(item, request.op);
    if (id.toLowerCase() !== request.ids[i]!.toLowerCase()) return null;
    const asked = request.ids[i]!;
    if (request.op === "return" && request.expectedSubmissionIds[i] === null && item.outcome !== "skipped") return null;
    if (item.outcome === "skipped") parsed.push({ id: asked, outcome: "skipped", reason: item.reason as SkippedReason });
    else parsed.push(typeof item.published === "number" ? { id: asked, outcome: "done", published: item.published } : { id: asked, outcome: "done" });
  }
  return parsed;
}

/** One route per body, so each body is checked against its own operation of the contract. */
function post(call: SkupnoCall, assignmentId: string, body: ExtendBody | ReturnBody | PublishBody) {
  const params = { assignmentId };
  if ("scope" in body) return call(ROUTES.extend, { params, query: undefined, body });
  if ("comment" in body) return call(ROUTES.return, { params, query: undefined, body });
  return call(ROUTES.publish, { params, query: undefined, body });
}

export async function sendSkupno(call: SkupnoCall, request: SkupnoRequest): Promise<SkupnoOutcome> {
  const body = bodyOf(request);
  if (body === null || !UUID.test(request.assignmentId)) return { kind: "greska", code: "invalid" };
  try {
    const result = await post(call, request.assignmentId, body);
    if (result.ok) {
      const items = result.status === 200 ? parse(request, result.body) : null;
      return items === null ? UNKNOWN : { kind: "odgovor", items };
    }
    switch (result.status) {
      case 401: return { kind: "session-expired" };
      // A refusal reads as "not found": nothing about another teacher's assignment is told.
      case 403: case 404: return { kind: "greska", code: "not_found" };
      case 409: return { kind: "greska", code: "conflict" };
      case 400: case 413: case 415: case 422: return { kind: "greska", code: "invalid" };
      default: return result.code === "client_rejected" ? { kind: "greska", code: "invalid" } : UNKNOWN;
    }
  } catch {
    return UNKNOWN;
  }
}
