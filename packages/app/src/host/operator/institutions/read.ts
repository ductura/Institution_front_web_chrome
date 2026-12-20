import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

const LIST = "ops.institutions.get";
const CREATE = "ops.institutions.post";
const APPOINT = "ops.institution-administrators.post";
const BRANDING = "ops.institution-branding.put";

type ListBody = Extract<ApiResult<typeof LIST>, { ok: true }>["body"];
export type Institution = ListBody["institutions"][number];
export type OnboardingEvent = ListBody["events"][number];
export type InstitutionsData = { institutions: readonly Institution[]; events: readonly OnboardingEvent[]; truncated: boolean };
type InstitutionsRead = { kind: "ready"; data: InstitutionsData } | { kind: "denied" | "unavailable" };
export type InstitutionsState = InstitutionsRead | { kind: "loading" };

/** What a write came to: only "done" is a saved change; the rest are shown as refused or unconfirmed, never as done. */
export type WriteResult = { kind: "done"; created?: boolean } | { kind: "denied" | "invalid" | "conflict" | "notFound" | "failed" };

/** NF-O-USTANOVE-WEB: one read of the institutions and the log. 401/403 is "denied"; an empty list is a state of its own; anything else is "unavailable". */
export async function readInstitutions(options?: ApiOptions): Promise<InstitutionsRead> {
  try {
    const answer = await createApi(options)(LIST, { params: undefined, query: {}, body: undefined });
    if (answer.ok) return { kind: "ready", data: { institutions: answer.body.institutions, events: answer.body.events, truncated: answer.body.truncated } };
    return answer.status === 401 || answer.status === 403 ? { kind: "denied" } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

function refused(status: number): WriteResult {
  if (status === 401 || status === 403) return { kind: "denied" };
  if (status === 409) return { kind: "conflict" };
  if (status === 404) return { kind: "notFound" };
  return status === 400 || status === 413 || status === 415 || status === 422 ? { kind: "invalid" } : { kind: "failed" };
}

export type CreateInput = { slug: string; displayName: string; aaiHomeOrg: string; studentSeats: number; teacherSeats: number; networkEngineerSeats: number; institutionAdminSeats: number; requestRef: string };
/** Creates the institution; the server answers 200 with created=false when it was already there with the same data. */
export async function createInstitution(input: CreateInput, options?: ApiOptions): Promise<WriteResult> {
  try {
    const answer = await createApi(options)(CREATE, { params: undefined, query: undefined, body: input });
    return answer.ok ? { kind: "done", created: answer.body.created } : refused(answer.status);
  } catch {
    return { kind: "failed" };
  }
}

/** Appoints the first administrator of an institution by the identifier AAI@EduHr gives them. */
export async function appointAdministrator(slug: string, input: { hrEduPersonUniqueId: string; requestRef: string }, options?: ApiOptions): Promise<WriteResult> {
  try {
    const answer = await createApi(options)(APPOINT, { params: { slug }, query: undefined, body: input });
    return answer.ok ? { kind: "done", created: answer.body.appointed } : refused(answer.status);
  } catch {
    return { kind: "failed" };
  }
}

export type BrandInput = { shortLabel: string; logoMediaType: "image/png" | "image/webp" | null; logoBase64: string | null; requestRef: string };
/** Sets the display mark of an institution; the optional fields stay null. */
export async function setBranding(slug: string, input: BrandInput, options?: ApiOptions): Promise<WriteResult> {
  try {
    const body = { ...input, universityNameHr: null, universityNameEn: null, sourceUrl: null, permissionNote: null };
    const answer = await createApi(options)(BRANDING, { params: { slug }, query: undefined, body });
    return answer.ok ? { kind: "done" } : refused(answer.status);
  } catch {
    return { kind: "failed" };
  }
}
