import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// NF-N-OBJAVA-WEB: the announcements reach the server only through src/client (createApi), never through a network
// primitive or an API path of their own; the same guard covers the student's list.
const FORBIDDEN = /\bfetch\s*\(|XMLHttpRequest|\bWebSocket\b|\bEventSource\b|sendBeacon|\baxios\b|["'`]\/?api\/|\/api\/v1/;
const DIRS = [import.meta.dirname, join(import.meta.dirname, "../../../student/courses")];

describe("no direct API in the announcements", () => {
  it("source files hold no network primitive and no API URL", () => {
    const files = DIRS.flatMap((dir) => readdirSync(dir).filter((f) => /^(announcements|AnnouncementList|CourseAnnouncements|model|messages)(\..+)?\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && (dir !== DIRS[1] || /announcement/i.test(f))).map((f) => join(dir, f)));
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const file of files) expect({ file, hit: FORBIDDEN.test(readFileSync(file, "utf8")) }).toEqual({ file, hit: false });
  });
  it("reaches the routes by operation id", () => {
    const src = readFileSync(join(import.meta.dirname, "model.ts"), "utf8") + readFileSync(join(DIRS[1]!, "announcements.ts"), "utf8");
    for (const op of ["teacher.course-announcements.post", "teacher.course-announcements.get", "student.course-announcements.get"]) expect(src).toContain(`"${op}"`);
  });
});
