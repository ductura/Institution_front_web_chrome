/**
 * The change between the last two distinct submitted revisions (B46, B44, B58, B24, D69):
 * work.submitted-round.get, read through createApi.
 *
 * It names every way the read can end. A 403 is its own answer (`forbidden`): the contract does not yet say
 * that a student may call the route, so the page says it waits for the server instead of "no changes".
 * A body that contradicts itself is `unavailable`, never shown as an empty round.
 */
import { createApi } from "./api";

export type RoundBlock = { readonly kind: string; readonly text: string; readonly change: "unchanged" | "removed" | "added" };
export type SubmittedRound = {
  readonly fromRevision: number | null;
  readonly toRevision: number | null;
  readonly changed: boolean;
  readonly blocks: readonly RoundBlock[];
};
export type SubmittedRoundResult =
  | { readonly kind: "ready"; readonly snapshot: SubmittedRound }
  | { readonly kind: "signedOut" | "forbidden" | "notFound" | "unavailable" };

/** The range must be ordered and `changed` must agree with the blocks. */
export function roundIsConsistent({ fromRevision, toRevision, changed, blocks }: SubmittedRound): boolean {
  if (toRevision !== null && (!Number.isSafeInteger(toRevision) || toRevision < 1)) return false;
  if (fromRevision === null) return !changed && blocks.length === 0;
  return Number.isSafeInteger(fromRevision) && fromRevision > 0 && toRevision !== null && fromRevision < toRevision
    && changed === blocks.some((block) => block.change !== "unchanged");
}

export async function readSubmittedRound(documentId: string, api = createApi()): Promise<SubmittedRoundResult> {
  try {
    const answer = await api("work.submitted-round.get", { params: { documentId }, query: undefined, body: undefined });
    if (answer.ok) return roundIsConsistent(answer.body) ? { kind: "ready", snapshot: answer.body } : { kind: "unavailable" };
    switch (answer.status) {
      case 401: return { kind: "signedOut" };
      case 403: return { kind: "forbidden" };
      case 404: return { kind: "notFound" };
      default: return { kind: "unavailable" };
    }
  } catch {
    return { kind: "unavailable" };
  }
}
