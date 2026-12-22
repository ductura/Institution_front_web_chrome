// STU-PLANER: the student's left panel with "Moj plan do roka" under the writing planner and the teacher's stages
// ("Napredak"). Only a course assignment has a plan on the server, so a mentored work keeps the panel as it was.
import { leftSectionsFor } from "../left/LeftSectionsHost";
import { PersonalSteps } from "./PersonalSteps";

export function studentLeftSections(assignmentId: string, documentId: string | undefined, dueAt: string | null | undefined, ownDueAt: string | null | undefined, courseWork: boolean): ReturnType<typeof leftSectionsFor> {
  const sections = leftSectionsFor(assignmentId, documentId, dueAt, undefined, courseWork);
  if (!courseWork) return sections;
  return { ...sections, progress: <>{sections.progress}<PersonalSteps key={assignmentId} assignmentId={assignmentId} dueAt={ownDueAt} /></> };
}
