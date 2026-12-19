import { createApi, type ApiResult } from "./api";

type Milestones = Extract<ApiResult<"work.milestones.get">, { ok: true }>["body"]["milestones"];
export type WorkMilestone = Milestones[number];

export async function readWorkMilestones(documentId: string, api = createApi()) {
  return api("work.milestones.get", { params: { documentId }, query: undefined, body: undefined });
}
