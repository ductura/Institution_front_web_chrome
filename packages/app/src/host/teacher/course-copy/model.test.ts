import type { TeacherCourse } from "@/components/teacher/teacher-courses-read";
import { describe, expect, it } from "vitest";
import { parseShiftDays, shiftDeadline, targetsOf } from "./model";

const course = (id: string, name: string, academicYear: string): TeacherCourse =>
  ({ id, name, academicYear, aiPolicy: "encouraged", assignments: [] });

describe("course transfer preview", () => {
  it("omits the source and lists newer academic years first", () => {
    const source = course("source", "Izvor", "2026/2027");
    const past = course("past", "Prije", "2025/2026");
    const next = course("next", "Novi", "2027/2028");
    const latest = course("latest", "Zadnji", "2028/2029");
    expect(targetsOf([past, source, next, latest], source.id)).toEqual([latest, next, past]);
    expect(targetsOf([source], source.id)).toEqual([]);
  });

  it("accepts only whole days from 0 to 731", () => {
    for (const days of ["0", "364", "731"]) expect(parseShiftDays(days)).toBe(Number(days));
    for (const days of ["", " ", "-1", "1.5", "1e2", "732"]) expect(parseShiftDays(days)).toBeNull();
  });

  it("matches Zagreb wall time and the database's clock-change rule", () => {
    expect(shiftDeadline("2026-03-28T15:15:12.123Z", 1)).toBe("2026-03-29T14:15:12.123Z");
    expect(shiftDeadline("2026-03-28T01:30:00Z", 1)).toBe("2026-03-29T01:30:00.000Z");
    expect(shiftDeadline("2026-10-24T00:30:00Z", 1)).toBe("2026-10-25T01:30:00.000Z");
    expect(shiftDeadline("2026-10-25T00:30:00Z", 0)).toBe("2026-10-25T00:30:00.000Z");
    expect(shiftDeadline("nepoznato", 364)).toBeNull();
  });
});
