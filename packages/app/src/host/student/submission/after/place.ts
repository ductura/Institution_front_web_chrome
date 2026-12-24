// Where the student goes on reading: "Dokle sam stao" of the work, kept on the server and shown to nobody else.
import { createApi } from "@/client/api";

const UUID = /^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;

/** Null for no place, undefined when it could not be read. The note beside it is sealed and is not used here. */
export async function readPlace(documentId: string): Promise<string | null | undefined> {
  try {
    const answer = await createApi()("work.sealed-self-note.get", { params: { documentId }, query: undefined, body: undefined });
    return answer.ok ? answer.body.readingPlace?.place.nodeId ?? null : undefined;
  } catch {
    return undefined;
  }
}

/** Keeps a paragraph, or no place for null; tells whether the server has it. */
export async function savePlace(documentId: string, nodeId: string | null): Promise<boolean> {
  try {
    const call = createApi();
    const answer = nodeId === null
      ? await call("work.reading-place.delete", { params: { documentId }, query: undefined, body: undefined })
      : await call("work.reading-place.put", { params: { documentId }, query: undefined, body: { place: { nodeId, offset: 0 } } });
    return answer.ok;
  } catch {
    return false;
  }
}

/** The list of literature and what our engine adds have no paragraph on the server; the last one above stands for them. */
export function paragraphFor(block: string, order: readonly string[]): string {
  return UUID.test(block) ? block : order.slice(0, Math.max(0, order.indexOf(block))).findLast((id) => UUID.test(id)) ?? block;
}
