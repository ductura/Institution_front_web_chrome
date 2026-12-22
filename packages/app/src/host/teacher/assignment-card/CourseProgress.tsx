"use client";

import { createContext, useEffect, useState, type RefObject } from "react";
import type { TeacherCourse } from "../../../../../../src/components/teacher/teacher-courses-read";
import { readAssignmentVersion } from "../../../../../../src/client/teacher-assignment";
import { loadAggregate, type AggregateView } from "../course-aggregate/model";
import { courseAggregatePort } from "../course-aggregate/port";

// Publish the existing task reads to the course summary without a second
// request for every assignment. An incomplete read never contributes a zero.
export const RequestCountContext = createContext<((count: number | undefined) => void) | null>(null);

export function useCourseProgress(course: TeacherCourse, node?: RefObject<HTMLElement | null>) {
  const [view, setView] = useState<AggregateView | null>(null);
  useEffect(() => {
    let live = true;
    setView(null);
    async function read() {
      for (const task of course.assignments) {
        const flag = await readAssignmentVersion(task.id);
        if (!live || flag.kind !== "ready" || flag.value.courseId !== course.id) return;
        if (flag.value.isPractice) continue;
        const result = await loadAggregate(courseAggregatePort(), course.id, [{ assignmentId: task.id }]);
        if (live) setView(result);
        return;
      }
    }
    const observer = node && typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) {
        observer?.disconnect();
        void read().catch(() => undefined);
      }
    }) : null;
    if (!node || !observer) void read().catch(() => undefined);
    else if (node.current) observer.observe(node.current);
    return () => { live = false; observer?.disconnect(); };
  }, [course, node]);
  return view;
}

export function ProgressBar({ view }: { view: AggregateView | null }) {
  if (view?.kind !== "ready" || !view.measures.every(m => m.shown)) return null;
  return <i role="img" aria-label={view.chartAlt} title={view.chartAlt}>
    {view.measures.map(m => m.shown && <i key={m.key} style={{ flex: m.count }} />)}
  </i>;
}
