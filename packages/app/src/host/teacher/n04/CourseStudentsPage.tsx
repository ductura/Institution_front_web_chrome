"use client";

import { useMemo } from "react";

import CourseStudents from "./CourseStudents";
import { courseAssistantPort } from "../course-assistant/port";
import { courseStudentsPort, signInWhenSignedOut } from "./port";
import CourseAnnouncements from "./announcements/CourseAnnouncements";
import { createApi } from "../../../../../../src/client/api";
import { useHost } from "../../context";
import type { SkupnoCall } from "../submissions/skupno/contract";
import { skupnoPort } from "../submissions/skupno/port";

/** The route's N-04 (PIL-K-N04): the roster over the real port; createApi is made per read, in the browser. */
const port = courseStudentsPort();
const assistant = courseAssistantPort();

export default function CourseStudentsPage({ courseId }: { courseId: string }) {
  const { base } = useHost();
  // NF-N-SKUPNO-WEB: the bulk actions over the transport of createApi (cast as in the other host pages).
  const skupno = useMemo(
    () => skupnoPort(createApi() as unknown as SkupnoCall, () => signInWhenSignedOut({ kind: "signedOut" }, base, courseId)),
    [base, courseId],
  );
  return <CourseStudents courseId={courseId} port={port} assistant={assistant} skupno={skupno} announcements={(courseName, group) =>
    <CourseAnnouncements courseId={courseId} courseName={courseName} {...(group ? { groupName: group } : {})} />} />;
}
