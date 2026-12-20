"use client";

import { useEffect, useMemo, useState } from "react";
import { kindOf, openRevision, type ReturnedWork } from "../home/model";
import { readReturns } from "../home/next-read";
import type { Course, CoursesRead, WorkState } from "./read";

type Returns = ReadonlyMap<string, ReturnedWork>;
const none: Returns = new Map();

// One optional read per list, never a request per task. Never reuse a previous visit's data.
export function useReturnsFor(owner: object | null): Returns {
  const [snapshot, setSnapshot] = useState<{ owner: object; returns: Returns } | null>(null);
  useEffect(() => {
    if (!owner) return;
    let live = true;
    void readReturns().then(returns => {
      if (live && returns) setSnapshot({ owner, returns });
    }).catch(() => undefined);
    return () => { live = false; };
  }, [owner]);
  return snapshot?.owner === owner ? snapshot.returns : none;
}

export function courseRevisions(read: CoursesRead | null, returns: Returns): Returns {
  if (!returns.size || read?.kind !== "ready" || !read.states) return none;
  const active = new Map<string, ReturnedWork>();
  for (const course of read.courses) {
    for (const a of course.assignments) {
      const revision = returns.get(a.id.toLowerCase());
      if (!revision) continue;
      const kind = kindOf(a, read.states);
      if (openRevision({ kind, submitted: read.submitted?.get(a.id) ?? null }, revision)) active.set(a.id, revision);
    }
  }
  return active;
}

export function useCourseRevisions(read: CoursesRead | null): Returns {
  const returns = useReturnsFor(read?.kind === "ready" && read.states?.size ? read : null);
  return useMemo(() => courseRevisions(read, returns), [read, returns]);
}

// Project before computing the course's nearest deadline, progress and task actions.
export function revisionView(courses: Course[], states: ReadonlyMap<string, WorkState> | null, revisions: Returns) {
  if (!revisions.size || !states) return { courses, states };
  const effective = new Map(states);
  const updated = courses.map(c => ({
    ...c, assignments: c.assignments.map(a => {
      const revision = revisions.get(a.id);
      if (!revision) return a;
      effective.set(a.id, "in_progress");
      return { ...a, noticeFirst: false, dueAt: revision.dueAt ?? "", extendedDueAt: null };
    }),
  }));
  return { courses: updated, states: effective };
}
