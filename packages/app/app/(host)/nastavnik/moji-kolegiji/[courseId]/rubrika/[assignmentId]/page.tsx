import { Suspense } from "react";

import RubricAnalytics from "../../../../../../../src/host/teacher/rubric-analytics/RubricAnalytics";

type Search = Record<string, string | string[] | undefined>;

/** NTE-NOV-3 "Analitika rubrike": one assignment of a course; `?grupa=` opens one group's counts. */
export default async function Page({ params, searchParams }: { params: Promise<{ courseId: string; assignmentId: string }>; searchParams: Promise<Search> }) {
  const { courseId, assignmentId } = await params;
  const grupa = (await searchParams).grupa;
  return <Suspense><RubricAnalytics courseId={courseId} assignmentId={assignmentId} group={typeof grupa === "string" ? grupa : ""} /></Suspense>;
}
