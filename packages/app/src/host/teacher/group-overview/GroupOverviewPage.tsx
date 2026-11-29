"use client";

import { courseStudentsPort } from "../n04/port";
import GroupOverview from "./GroupOverview";

/** The route's "Pregled grupe" over the same real port as N-04; createApi is made per read, in the browser. */
const port = courseStudentsPort();

/** `group` is the route parameter as Next.js hands it over: already decoded, so it must not be decoded again. */
export default function GroupOverviewPage({ courseId, group }: { courseId: string; group: string }) {
  return <GroupOverview courseId={courseId} group={group} port={port} />;
}
