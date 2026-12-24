import { answerWithKey, releaseShown } from "../../packages/app/src/host/shared/actions/request-key";
import { createApi, type ApiResult } from "./api";

type Messages = Extract<ApiResult<"work.messages.get">, { ok: true }>["body"]["messages"];
export type WorkMessage = Messages[number];

export async function readWorkMessages(documentId: string, api = createApi()) {
  return api("work.messages.get", { params: { documentId }, query: undefined, body: undefined });
}

/**
 * Pressing "send" again after a lost answer repeats the same message (`requestKey`), so it is never written twice.
 * `shown`: the messages on screen now, for a screen that lists them and also calls `settleShownMessages`.
 */
export async function sendWorkMessage(documentId: string, text: string, api = createApi(), shown?: readonly WorkMessage[]) {
  return answerWithKey(`work.messages.post:${documentId}`, { text }, (requestKey) =>
    api("work.messages.post", { params: { documentId }, query: undefined, body: { text, requestKey } }),
  shown && { shown: { ids: new Set(shown.map(({ id }) => id)), idOf: ({ body }) => body.id } });
}

/**
 * The texts whose lost answer the read list has made up for: they are written, and the same text is a new message again.
 * The contract names only the side that wrote, so the same text sent at that moment by someone else on it looks the same.
 */
export function settleShownMessages(documentId: string, messages: readonly WorkMessage[], role: WorkMessage["senderRole"]): string[] {
  return releaseShown(`work.messages.post:${documentId}`, messages.filter(({ senderRole }) => senderRole === role).map(({ id, text }) => ({ id, content: { text } })))
    .map(({ text }) => text);
}
