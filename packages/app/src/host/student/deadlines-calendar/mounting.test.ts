import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { resolve } from "../../../routes";

// The deadlines export is reachable as a page of its own: the route table resolves the path for a student (and
// only for a student), and the Next page of that path mounts the page.
const PATH = "/student/rokovi-u-kalendar";

describe("the deadlines calendar page is mounted", () => {
  it("the route table opens it for a student only", () => {
    expect(resolve(PATH, "student")).toMatchObject({ kind: "page", page: { label: "Rokovi u kalendar" } });
    expect(resolve(PATH, "teacher")).not.toMatchObject({ kind: "page" });
  });
  it("the Next page renders DeadlinesCalendarPage", () => {
    const page = readFileSync(join(import.meta.dirname, "../../../../app/(host)/student/rokovi-u-kalendar/page.tsx"), "utf8");
    expect(page).toContain("DeadlinesCalendarPage");
  });
});
