"use client";

import { courseStudentsPort } from "../n04/port";
import GroupOverview from "./GroupOverview";
import { groupFromSegment } from "./model";

/** The route's "Pregled grupe" over the same real port as N-04; createApi is made per read, in the browser. */
const port = courseStudentsPort();

export default function GroupOverviewPage({ courseId, segment }: { courseId: string; segment: string }) {
  return <GroupOverview courseId={courseId} group={groupFromSegment(segment)} port={port} />;
}
