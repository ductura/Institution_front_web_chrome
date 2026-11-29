import { Suspense } from "react";

import GroupOverviewPage from "../../../../../../../src/host/teacher/group-overview/GroupOverviewPage";

/** "Pregled grupe" (FUN-GRUPA-WEB): one group of a course, over the roster route (N-04's port). `grupa` is the group name, already decoded by Next.js. */
export default async function Page({ params }: { params: Promise<{ courseId: string; grupa: string }> }) {
  const { courseId, grupa } = await params;
  return <Suspense><GroupOverviewPage courseId={courseId} group={grupa} /></Suspense>;
}
