// EDI-R10: the student's side of the teacher's text proposals, over the generated client
// (collaboration.suggestions-list-reasons / suggestions-list / suggestion-accept / suggestion-reject.post). The route is called as the contract
// gives it; the client never names an author, a role or a state. A list that is not exactly the
// documented shape is unavailable as a whole (never shown in part), and a refusal is never shown as
// "no proposals". The contract has no row counter, so `rowSeq` of the card model is a fixed 1 that
// no request carries (assumption, recorded in the PR).
import { createApi, type ApiOptions, type ApiResult } from "../../../../../../src/client/api.ts";
import { suggestionsFromList, type ActionOutcome, type Suggestion } from "../../../../../../src/components/editor/suggestions/index.ts";

export type ProposalsRead =
  /** `offersReason` is false while the list comes from the old route: that server takes no reason (E27). */
  | { readonly kind: "ok"; readonly suggestions: readonly Suggestion[]; readonly offersReason: boolean }
  | { readonly kind: "signedOut" | "forbidden" | "unavailable" };

export type AcceptedProposal = Extract<ApiResult<"collaboration.suggestion-accept.post">, { ok: true }>["body"];
export type ProposalAcceptance =
  | { readonly kind: "ok"; readonly accepted: AcceptedProposal }
  | { readonly kind: Exclude<ActionOutcome, "ok" | "pending"> };

const outcomeOf = (status: number): Exclude<ActionOutcome, "ok" | "pending"> => {
  switch (status) {
    case 401: return "signedOut";
    case 403: case 404: return "forbidden";
    case 409: return "conflict";
    case 400: case 422: return "invalid";
    default: return "unavailable";
  }
};

export async function readProposals(documentId: string, options: ApiOptions = {}): Promise<ProposalsRead> {
  try {
    const api = createApi(options);
    const input = { params: undefined, query: undefined, body: { documentId } };
    const withReasons = await api("collaboration.suggestions-list-reasons.post", input);
    // A server older than the web has no such route (404): the old list is read once, so no proposal is lost.
    const offersReason = withReasons.ok || withReasons.status !== 404;
    const answer = offersReason ? withReasons : await api("collaboration.suggestions-list.post", input);
    if (!answer.ok) return { kind: answer.status === 401 ? "signedOut" : answer.status === 403 ? "forbidden" : "unavailable" };
    // Re-shaped to the card model, then checked by the model's own reader: any row out of shape voids the list.
    const suggestions = suggestionsFromList({
      suggestions: answer.body.suggestions.map((s) => ({
        id: s.suggestionId, state: s.state, row_seq: 1, anchor: s.anchor, replacement: s.text, is_own: s.isOwn, opened_window: s.createdWindow,
        ...("rejectReason" in s && s.rejectReason !== undefined && { reject_reason: s.rejectReason }),
      })),
    });
    return suggestions ? { kind: "ok", suggestions, offersReason } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

/** The accepted bytes are checked against the isolated edit before the host changes the work. */
export async function acceptProposal(suggestionId: string, options: ApiOptions = {}): Promise<ProposalAcceptance> {
  try {
    const answer = await createApi(options)("collaboration.suggestion-accept.post", { params: undefined, query: undefined, body: { suggestionId } });
    return answer.ok ? { kind: "ok", accepted: answer.body } : { kind: outcomeOf(answer.status) };
  } catch {
    return { kind: "unavailable" };
  }
}

/** A rejection changes no text and needs no save boundary. */
export async function rejectProposal(suggestionId: string, options: ApiOptions = {}, reason?: string): Promise<ActionOutcome> {
  try {
    const answer = await createApi(options)("collaboration.suggestion-reject.post",
      { params: undefined, query: undefined, body: { suggestionId, ...(reason !== undefined && { reason }) } });
    return answer.ok ? (answer.status === 204 ? "ok" : "unavailable") : outcomeOf(answer.status);
  } catch {
    return "unavailable";
  }
}
