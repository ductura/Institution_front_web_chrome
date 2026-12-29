import type { InterviewQuestion } from "@/client/work-interview";
import { consultHr } from "../editor/work/consult/messages.hr";

// The question already carries its own binding. Never substitute the current rubric.
export function interviewCriterion(link: InterviewQuestion["criterion"]): string | undefined {
  if (!link) return undefined;
  const { rubricVersion, criterionId, title } = link;
  if (rubricVersion === 0) {
    const name = Object.entries(consultHr.criteria.names).find(([id]) => id === criterionId)?.[1];
    return name && title === `workingCriteria.${criterionId}`
      ? `Kriterij „${name}” iz zadane rubrike`
      : "Naziv kriterija iz zadane rubrike nije dostupan.";
  }
  return title.trim()
    ? `Kriterij „${title}” iz rubrike (verzija ${rubricVersion})`
    : "Naziv kriterija nije dostupan.";
}
