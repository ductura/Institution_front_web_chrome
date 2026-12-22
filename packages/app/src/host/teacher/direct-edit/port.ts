// The teacher's side of the direct edits (WEB-1703; ARH-E6; D-34). The teacher never writes into the
// work: an edit is a suggestion on a quote of it (collaboration.suggestions.post), and while the
// student allows direct edits the student's own editor applies it. The setting is read through the
// student's real port. The server takes no key for a repeated send, so a lost answer is `unknown`
// and the model settles it from the list, never by sending again.
import type { TextAnchor } from "@/domain/collaboration";
import { createApi, type ApiOptions, type ApiResult } from "@/client/api";
import { directEditPort } from "../../student/direct-edit-setting/port";
import type { EditList, EditSend, TeacherEditPort } from "./model";

/** Off until the student's editor applies a sent edit by itself; until then the area is not drawn. */
export const TEACHER_EDIT_WRITABLE = false;

export function sendOutcome(result: ApiResult<"collaboration.suggestions.post">): EditSend {
  if (result.ok) return { kind: "sent", id: result.body.suggestionId };
  if (result.status === 401) return { kind: "signedOut" };
  if (result.code === "client_rejected") return { kind: "rejected" };
  // A refusal counts as "not sent" only when the answer names a declared error; any other 4xx does not.
  if (result.status < 400 || result.status >= 500 || result.code === "unexpected") return { kind: "unknown" };
  if (result.status === 409) return { kind: "stale" };
  if (result.status === 403 || result.status === 404) return { kind: "noAccess" };
  return { kind: "rejected" };
}

export function listOutcome(result: ApiResult<"collaboration.suggestions-list.post">): EditList {
  if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
  return {
    kind: "ready",
    rows: result.body.suggestions.map((s) => ({ id: s.suggestionId, anchor: s.anchor as TextAnchor, text: s.text, state: s.state, own: s.isOwn })),
  };
}

export function teacherEditPort(options?: ApiOptions): TeacherEditPort {
  return {
    ...directEditPort(options),
    async list(documentId) {
      try {
        return listOutcome(await createApi(options)("collaboration.suggestions-list.post",
          { params: undefined, query: undefined, body: { documentId } }));
      } catch {
        return { kind: "unavailable" };
      }
    },
    async submitEdit(documentId, edit) {
      try {
        return sendOutcome(await createApi(options)("collaboration.suggestions.post",
          { params: undefined, query: undefined, body: { documentId, anchor: edit.anchor, text: edit.text } }));
      } catch {
        return { kind: "unknown" };
      }
    },
  };
}
