"use client";

import { useEffect, useState } from "react";

import { readAssignmentVersion } from "@/client/teacher-assignment";
import { workFrameMessages as text } from "./messages.hr";

/** The AI rule of the assignment's current version; null until read, and when this teacher cannot read it. */
export function useAiRule(assignmentId: string | null): keyof typeof text.aiRule | null {
  const [rule, setRule] = useState<keyof typeof text.aiRule | null>(null);
  useEffect(() => {
    setRule(null);
    if (assignmentId === null) return;
    let live = true;
    void readAssignmentVersion(assignmentId).then((read) => { if (live && read.kind === "ready") setRule(read.value.aiPolicy); });
    return () => { live = false; };
  }, [assignmentId]);
  return rule;
}
