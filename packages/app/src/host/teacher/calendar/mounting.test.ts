import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { navFor } from "../../../../../../src/components/shell/nav";
import { resolve } from "../../../routes";

const PATH = "/nastavnik/kalendar";

describe("the teacher calendar is mounted", () => {
  it("is an item of the teacher's navigation only", () => {
    expect(navFor("teacher").map((i) => i.href)).toContain(PATH);
    expect(navFor("student").map((i) => i.href)).not.toContain(PATH);
  });
  it("the route table opens it for a teacher only", () => {
    expect(resolve(PATH, "teacher")).toMatchObject({ kind: "page", page: { label: "Kalendar" } });
    expect(resolve(PATH, "student")).not.toMatchObject({ kind: "page" });
  });
  it("the Next page renders TeacherCalendarPage", () => {
    expect(readFileSync(join(import.meta.dirname, "../../../../app/(host)/nastavnik/kalendar/page.tsx"), "utf8")).toContain("TeacherCalendarPage");
  });
});
