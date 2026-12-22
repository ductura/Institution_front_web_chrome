import { createApi, type ApiOptions, type ApiResult } from "@/client/api";

import type { ListRead } from "../../shared/actions/action-list";
import { milestonesOf, type Draft, type TemplateVersion } from "./model";

const READ = "institution.milestone-template.get";
const WRITE = "institution.milestone-template.put";

export type Template = { current: TemplateVersion | null; versions: readonly TemplateVersion[] };

export async function readTemplate(options?: ApiOptions): Promise<ListRead<Template>> {
  try {
    const answer = await createApi(options)(READ, { params: undefined, query: {}, body: undefined });
    if (answer.ok) return { kind: "ok", value: { current: answer.body.current, versions: answer.body.versions } };
    if (answer.status === 401) return { kind: "signedOut" };
    if (answer.status === 403) return { kind: "denied" };
  } catch {
    return { kind: "unavailable" };
  }
  return { kind: "unavailable" };
}

/** Saves a new version based on the one the administrator saw (`expectedVersion`; 0 when none was saved yet). */
export const saveTemplate = (expectedVersion: number, draft: Draft): Promise<ApiResult<typeof WRITE>> =>
  createApi()(WRITE, {
    params: undefined, query: undefined,
    body: { expectedVersion, requireFinalStageApproval: draft.requireFinalStageApproval, milestones: milestonesOf(draft) },
  });
