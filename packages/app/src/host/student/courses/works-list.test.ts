import { describe, expect, it } from "vitest";

import { arrangeWorks, groupWorks, inState, recoverWorks, withPublished, type Work } from "./works-list";
import { linesOf } from "./MiniSheet";

const work = (id: string, kind: Work["kind"], academicYear = "2026/2027", late = false, courseName = "Ogledni kolegij"): Work => ({
  id, kind, late, row: {} as Work["row"],
  item: { assignmentId: id, title: `Rad ${id}`, courseName, academicYear, dueAt: "2099-01-01T00:00:00Z", extendedDueAt: null, noticeFirst: kind === "notice", state: null },
});
const heads = (works: Work[], mode: Parameters<typeof groupWorks>[1]) => groupWorks(works, mode).map(({ heading, items }) => [heading, items.map((one) => one.id).join("")]);

describe("groupWorks", () => {
  const works = [work("a", "submitted"), work("b", "work", "2026/2027", true), work("c", "task"), work("d", "notice"), work("e", "submitted", "2025/2026", false, "Drugi kolegij"), work("f", "task", "")];

  it("splits the newest year by state and keeps each earlier year together", () => {
    expect(heads(works, "state")).toEqual([["Za predati", "c"], ["Rok prošao", "b"], ["Čeka potvrdu uputa", "d"], ["Predano", "a"], ["Akademska godina 2025./26.", "e"], ["Bez akademske godine", "f"]]);
  });
  it("groups by year, by course or not at all, and never loses a work", () => {
    expect(heads(works, "year").map(([heading]) => heading)).toEqual(["Akademska godina 2026./27.", "Akademska godina 2025./26.", "Bez akademske godine"]);
    expect(heads(works, "course")).toEqual([["Ogledni kolegij", "abcdf"], ["Drugi kolegij", "e"]]);
    expect(heads(works, "flat")).toEqual([[null, "abcdef"]]);
    for (const mode of ["state", "year", "course", "flat"] as const) expect(groupWorks(works, mode).flatMap((group) => group.items)).toHaveLength(works.length);
  });
  it("splits the only year on the page by state, however old it is", () => {
    expect(heads([work("e", "submitted", "2025/2026")], "state")).toEqual([["Predano", "e"]]);
  });
});

describe("withPublished", () => {
  const grade = { kind: "grade", publishedAt: "2026-12-20T10:00:00Z", grade: "dobar (3)" } as const;
  const works = [work("a", "submitted"), work("b", "submitted"), work("c", "task"), work("e", "submitted", "2025/2026")];
  const seen = withPublished(works, new Map([["b", grade], ["e", grade]]));

  it("puts the newest year's published works first and leaves the others as they were", () => {
    expect(heads(seen, "state")).toEqual([["Ocjena je objavljena", "b"], ["Za predati", "c"], ["Predano", "a"], ["Akademska godina 2025./26.", "e"]]);
    expect(seen[0]).toBe(works[0]);
    expect(seen[3]).toMatchObject({ published: grade, leads: false });
  });
  it("keeps a published grade in sight while submitted works are hidden", () => {
    expect(arrangeWorks(seen, "rok", false).map((one) => one.id)).toEqual(["b", "c"]);
  });
  it("lets a later request for rework lead", () => {
    const back = (createdAt: string) => withPublished([{ ...work("r", "work"), row: { revision: { createdAt } } as Work["row"] }], new Map([["r", grade]]))[0]!.leads;
    expect([back("2026-12-19T10:00:00Z"), back("2026-12-21T10:00:00Z")]).toEqual([true, false]);
  });
});

describe("recoverWorks", () => {
  const works = [work("a", "work"), work("b", "submitted", "2025/2026")];
  it("offers one change that finds a work, and none when only a full reset does", () => {
    expect(recoverWorks(works, { q: "Rad a", year: "", state: "predano" })?.change).toEqual({ state: "sve" });
    expect(recoverWorks(works, { q: "Rad b", year: "2026/2027", state: "predano" })?.change).toEqual({ year: "" });
    expect(recoverWorks(works, { q: "nema", year: "", state: "sve" })).toBeNull();
    expect(recoverWorks(works, { q: "nema", year: "2026/2027", state: "predano" })).toBeNull();
  });
  it("keeps the closed set of states", () => {
    expect(inState(works, "predano").map((one) => one.id)).toEqual(["b"]);
    expect(inState(works, "zapredati").map((one) => one.id)).toEqual(["a"]);
  });
});

it("draws at least one line, at most six, and three while the words are not known", () => {
  expect([linesOf(undefined), linesOf(0), linesOf(900), linesOf(20_000)]).toEqual([3, 1, 3, 6]);
});
