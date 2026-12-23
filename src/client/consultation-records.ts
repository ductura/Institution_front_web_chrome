import { browserTransport, createApi, type ApiOptions, type ApiResult, type Input } from "./api";
import { askWorkVersions } from "./work-versions";

type Body<T> = Extract<T, { ok: true }> extends { body: infer Shape } ? Shape : never;
export type ConsultationRecord = Body<ApiResult<"work.consultation-records.post">>;
export type ConsultationAddition = Body<ApiResult<"work.consultation-additions.post">>;
export type ConsultationInput = Input<"work.consultation-records.post">["body"];
export type VersionsPage = Body<ApiResult<"work.versions-second.get">>;

async function readBody<T>(request: () => Promise<{ ok: true; body: T } | { ok: false }>): Promise<T | null> {
  try {
    const answer = await request();
    return answer.ok ? answer.body : null;
  } catch {
    return null;
  }
}

export async function readConsultations(documentId: string, options?: ApiOptions) {
  const answer = await readConsultationList(documentId, options);
  return answer.kind === "ready" ? answer.records : null;
}

/**
 * Design alignment 27. 11. 2026. (N-11): the list with the status that decides the
 * page: 401 leads to sign-in, 403 and 404 have their own states, the rest is a
 * read that can be tried again.
 */
export type ConsultationListRead =
  | { kind: "ready"; records: ConsultationRow[] }
  | { kind: "unauthorized" | "forbidden" | "not-found" | "unavailable" };

/** The student's answer to a record (SRV-ED-ZAPISNIK-POTVRDA); null while it is unanswered. */
export type ConsultationAnswer = { state: "confirmed" | "objected"; objection: string | null; answeredAt: string };
export type ConsultationRow = ConsultationRecord & { confirmation: ConsultationAnswer | null };

/** Reads the answer defensively: anything that is not a complete answer counts as unanswered. */
export function parseConfirmation(value: unknown): ConsultationAnswer | null {
  if (typeof value !== "object" || value === null) return null;
  const { state, objection, answeredAt } = value as Record<string, unknown>;
  if ((state !== "confirmed" && state !== "objected") || typeof answeredAt !== "string") return null;
  return { state, objection: typeof objection === "string" ? objection : null, answeredAt };
}

export const withConfirmation = (record: ConsultationRecord): ConsultationRow =>
  ({ ...record, confirmation: parseConfirmation((record as { confirmation?: unknown }).confirmation) });

export async function readConsultationList(documentId: string, options?: ApiOptions): Promise<ConsultationListRead> {
  try {
    const answer = await createApi(options)("work.consultation-records.get", {
      params: { documentId }, query: undefined, body: undefined,
    });
    if (answer.ok) {
      return Array.isArray(answer.body?.records)
        ? { kind: "ready", records: answer.body.records.map((r) => withConfirmation(r as ConsultationRecord)) }
        : { kind: "unavailable" };
    }
    if (answer.status === 401) return { kind: "unauthorized" };
    if (answer.status === 403) return { kind: "forbidden" };
    if (answer.status === 404) return { kind: "not-found" };
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function readConsultationVersions(documentId: string, beforeRevision: number | null, options: ApiOptions = {}) {
  if (beforeRevision !== null && (!Number.isSafeInteger(beforeRevision) || beforeRevision < 2)) return null;
  const transport = options.fetchImpl ?? browserTransport;
  const answer = await readBody(() => askWorkVersions(createApi({
    ...options,
    // The temporary contract bridge cannot serialise query parameters yet.
    // Attach the checked cursor to this route until the published client carries it.
    fetchImpl(input, init) {
      const url = new URL(String(input));
      if (beforeRevision !== null) url.searchParams.set("beforeRevision", String(beforeRevision));
      return transport(url, init);
    },
  }), documentId));
  if (answer?.nextBeforeRevision != null && beforeRevision !== null && answer.nextBeforeRevision >= beforeRevision) {
    return null;
  }
  return answer;
}

export function saveConsultation(documentId: string, body: ConsultationInput, options?: ApiOptions) {
  return readBody(() => createApi(options)("work.consultation-records.post", {
    params: { documentId }, query: undefined, body,
  }));
}

export type ConsultationAnswerResult =
  | { kind: "answered"; answer: ConsultationAnswer }
  | { kind: "already-answered" | "hidden" | "unauthorized" | "unavailable" };

/**
 * The student owner confirms a record or objects to it (once). 409 means it was answered
 * already (the caller re-reads); 403 and 404 mean this person may not answer it.
 */
export async function answerConsultationRecord(
  documentId: string,
  recordId: string,
  answer: { state: "confirmed" } | { state: "objected"; objection: string },
  options?: ApiOptions,
): Promise<ConsultationAnswerResult> {
  try {
    const result = await createApi(options)("work.consultation-confirmation.post", {
      params: { documentId, recordId }, query: undefined, body: answer,
    });
    if (result.ok) {
      const parsed = parseConfirmation(result.body);
      return parsed ? { kind: "answered", answer: parsed } : { kind: "unavailable" };
    }
    if (result.status === 401) return { kind: "unauthorized" };
    if (result.status === 409) return { kind: "already-answered" };
    if (result.status === 403 || result.status === 404) return { kind: "hidden" };
    return { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

export function addConsultationNote(documentId: string, recordId: string, text: string, options?: ApiOptions) {
  return readBody(() => createApi(options)("work.consultation-additions.post", {
    params: { documentId, recordId }, query: undefined, body: { text },
  }));
}
