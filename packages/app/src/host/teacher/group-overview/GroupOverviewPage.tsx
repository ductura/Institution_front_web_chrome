"use client";

import { courseStudentsPort } from "../n04/port";
import CourseAnnouncements from "../n04/announcements/CourseAnnouncements";
import GroupOverview from "./GroupOverview";
import { groupFromSegment } from "./model";

/** The route's "Pregled grupe" over the same real port as N-04; createApi is made per read, in the browser. */
const port = courseStudentsPort();

export default function GroupOverviewPage({ courseId, segment }: { courseId: string; segment: string }) {
  const group = groupFromSegment(segment);
  return <GroupOverview courseId={courseId} group={group} port={port} announcements={group === "" ? undefined : <CourseAnnouncements groupOverview courseId={courseId} groupName={group} />} />;
}
