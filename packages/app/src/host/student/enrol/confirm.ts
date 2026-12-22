// STE-UPS-1: the student sees the name of the course before the enrolment.
// The code is not spent by reading the name, so the reading is a port: the
// contract has no route that names a course from a code yet (open for the
// owner), and without the port the form enrols straight away as before.
import type { EnrollResult } from "./enroll.ts";

export type CoursePreview =
  | { kind: "found"; courseName: string }
  | Exclude<EnrollResult, { courseId: string }>;

export type PreviewCourse = (code: string) => Promise<CoursePreview>;
