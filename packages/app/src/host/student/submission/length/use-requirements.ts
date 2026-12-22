"use client";

// IDE-F3-WEB-PREDAJA-BLOK: the assignment's word range (student.assignment-requirements.get), the rehearsal's own
// read. A read that fails is "unavailable" and is said so; it never holds the submission.
import { useEffect, useState } from "react";

import { loadRequirements, type Requirements } from "../../../../../../../src/components/editor/submission-rehearsal/rehearsal-model";

export type RequirementsRead = (assignmentId: string) => Promise<NonNullable<Requirements>>;

const server: RequirementsRead = (assignmentId) => loadRequirements(assignmentId);

/** The range of one assignment; null while it is read. */
export function useRequirements(assignmentId: string, read: RequirementsRead = server): Requirements {
  const [requirements, setRequirements] = useState<Requirements>(null);
  useEffect(() => {
    let live = true;
    setRequirements(null);
    void read(assignmentId).then((found) => { if (live) setRequirements(found); }, () => { if (live) setRequirements({ kind: "nepoznato" }); });
    return () => { live = false; };
  }, [assignmentId, read]);
  return requirements;
}
