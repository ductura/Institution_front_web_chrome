"use client";

// WEB-PREDAJE-IMENA: the names the submissions list shows instead of the student's id. The source is the
// existing teacher.assignment-overview.get read (one row per student with the name), through the page's
// transport; no new route. A read that fails leaves the map empty, so the list falls back to the id as before.
import { useEffect, useState } from "react";

import { withWorkCodes } from "../anonymous-grading/names";
import type { GradingCall } from "../anonymous-grading/port";
import { readAssignmentOverview, type OverviewRow } from "../../../../../../src/client/teacher-reads.ts";

export type StudentNames = Readonly<Record<string, string>>;

/** The student id → name (or, graded anonymously, code) map; a row without either adds nothing. */
export function namesOf(rows: readonly OverviewRow[]): StudentNames {
  const names: Record<string, string> = {};
  for (const row of rows) if (row.name !== null) names[row.studentId] = row.name;
  return names;
}

export type AssignmentNames = {
  readonly names: StudentNames;
  /** The server left out the name of at least one student. */
  readonly hidden: boolean;
  /** At least one work is submitted; null while the list is not read or could not be. */
  readonly submitted: boolean | null;
};
const NONE: AssignmentNames = { names: {}, hidden: false, submitted: null };

/**
 * Reads the names of one assignment, again for each new `reload`; `onSignedOut` is called when the session has
 * ended. Names read before a reload are dropped at once: the ids they belong to may no longer be the same.
 */
export function useAssignmentNames(call: GradingCall, assignmentId: string, onSignedOut: () => void, reload = 0): AssignmentNames {
  const [state, setState] = useState<{ assignmentId: string; reload: number; read: AssignmentNames } | null>(null);
  useEffect(() => {
    let active = true;
    void readAssignmentOverview(call, assignmentId).then(async (read) => {
      // ANON-OCJENJIVANJE-LOGIKA: the same transport as the overview; a name left out becomes the work's code.
      const rows = read.kind === "ready" ? await withWorkCodes(call, assignmentId, read.rows) : [];
      if (!active) return;
      if (read.kind === "session-expired") onSignedOut();
      const some = (is: (row: OverviewRow) => boolean) => read.kind === "ready" && read.rows.some(is);
      setState({ assignmentId, reload, read: { names: namesOf(rows), hidden: some((row) => row.name === null), submitted: read.kind === "ready" ? some((row) => row.submitted) : null } });
    });
    return () => { active = false; };
  }, [call, assignmentId, onSignedOut, reload]);
  return state?.assignmentId === assignmentId && state.reload === reload ? state.read : NONE;
}
