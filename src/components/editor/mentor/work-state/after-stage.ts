import { createApi, type ApiOptions } from "../../../../client/api";

export type AfterStage = "none" | "submitted_to_office" | "defense_scheduled" | "defended";
export type AfterRead =
  | { readonly kind: "ok"; readonly stage: AfterStage; readonly defenseAt: string | null }
  | { readonly kind: "none" }
  | { readonly kind: "unavailable" };

/**
 * D03: the stage after the submission as the server holds it (work.thesis-stage.get). A 404 is a work without
 * a mentorship ("none": the card keeps its plain text); any other failure is "unavailable", never a stage.
 */
export async function readAfterStage(documentId: string, options?: ApiOptions): Promise<AfterRead> {
  try {
    const answer = await createApi(options)("work.thesis-stage.get", { params: { documentId }, query: undefined, body: undefined });
    if (!answer.ok) return answer.status === 404 ? { kind: "none" } : { kind: "unavailable" };
    return { kind: "ok", stage: answer.body.stage, defenseAt: answer.body.defenseAt };
  } catch {
    return { kind: "unavailable" };
  }
}

const STEPS = ["submitted_to_office", "defense_scheduled", "defended"] as const;

/** The three steps after the submission and where each stands (the same order as the Završni rad panel). */
export function afterSteps(stage: AfterStage): readonly { readonly id: (typeof STEPS)[number]; readonly on: boolean }[] {
  const at = stage === "none" ? -1 : STEPS.indexOf(stage);
  return STEPS.map((id, index) => ({ id, on: index <= at }));
}