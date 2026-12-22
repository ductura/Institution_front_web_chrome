import { answerWithKey } from "../../packages/app/src/host/shared/actions/request-key";
import { createApi, type ApiResult } from "./api";

type Messages = Extract<ApiResult<"work.messages.get">, { ok: true }>["body"]["messages"];
export type WorkMessage = Messages[number];

export async function readWorkMessages(documentId: string, api = createApi()) {
  return api("work.messages.get", { params: { documentId }, query: undefined, body: undefined });
}

/** Pressing "send" again after a lost answer repeats the same message (`requestKey`), so it is never written twice. */
export async function sendWorkMessage(documentId: string, text: string, api = createApi()) {
  return answerWithKey(`work.messages.post:${documentId}`, { text }, (requestKey) =>
    api("work.messages.post", { params: { documentId }, query: undefined, body: { text, requestKey } }));
}
