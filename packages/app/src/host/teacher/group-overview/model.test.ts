import { describe, expect, it } from "vitest";

import type { RosterStudent, RosterWork } from "../n04/model";
import { groupFromSegment, groupOverview, groupPath, stateOf, stateWords } from "./model";

const work = (assignmentId: string, status: RosterWork["status"], over: Partial<RosterWork> = {}): RosterWork =>
  ({ assignmentId, title: null, workType: "essay", status, ...over });
const student = (id: string, name: string | null, group: string | null, works: RosterWork[]): RosterStudent => ({ studentId: id, name, group, works });

const ROSTER: RosterStudent[] = [
  student("1", "Ana Šarić", "G1", [work("a", "submitted"), work("b", "writing", { workType: "seminar_paper" })]),
  student("2", "Ivan Babić", "G1", [work("a", "not_submitted"), work("b", "unconfirmed", { workType: "seminar_paper" })]),
  student("3", "Marta Čović", "G1", [work("a", "unknown"), work("b", "submitted", { workType: "seminar_paper" })]),
  student("4", "Luka Zorić", "G2", [work("a", "not_submitted")]),
  student("5", "Bez Grupe", null, [work("a", "not_submitted")]),
];

describe("group overview model", () => {
  it("lists only the students of the group, alphabetical by surname", () => {
    const o = groupOverview(ROSTER, "G1");
    if (o.kind !== "ready") throw new Error("ready expected");
    expect(o.students.map((s) => s.name)).toEqual(["Ivan Babić", "Marta Čović", "Ana Šarić"]);
  });
  it("counts exactly the submitted and not submitted works per assignment and names who has not submitted", () => {
    const o = groupOverview(ROSTER, "G1");
    if (o.kind !== "ready") throw new Error("ready expected");
    expect(o.assignments.map((a) => [a.assignmentId, a.label, a.submitted, a.notSubmitted, a.unknown, a.missing])).toEqual([
      ["a", "Esej", 1, 1, 1, ["Ivan Babić"]],
      ["b", "Seminarski rad", 1, 2, 0, ["Ivan Babić", "Ana Šarić"]],
    ]);
  });
  it("keeps different assignment titles for two works of the same type", () => {
    const o = groupOverview([
      student("1", "Ana Šarić", "G1", [
        work("a", "submitted", { title: "Prvi esej" }),
        work("b", "writing", { title: "Drugi esej" }),
      ]),
      student("2", "Ivan Babić", "G1", [
        work("a", "submitted", { title: "Prvi esej" }),
        work("b", "not_submitted", { title: "Drugi esej" }),
      ]),
    ], "G1");
    if (o.kind !== "ready") throw new Error("ready expected");
    expect(o.assignments).toEqual([
      { assignmentId: "a", label: "Prvi esej", submitted: 2, notSubmitted: 0, unknown: 0, missing: [] },
      { assignmentId: "b", label: "Drugi esej", submitted: 0, notSubmitted: 2, unknown: 0, missing: ["Ivan Babić", "Ana Šarić"] },
    ]);
  });
  it("applies no suppression threshold: a group of one student shows its exact numbers and name", () => {
    const o = groupOverview(ROSTER, "G2");
    if (o.kind !== "ready") throw new Error("ready expected");
    expect(o.assignments[0]).toMatchObject({ submitted: 0, notSubmitted: 1, missing: ["Luka Zorić"] });
  });
  it("shows a student with no group in no group", () => {
    for (const g of ["G1", "G2"]) {
      const o = groupOverview(ROSTER, g);
      expect(o.kind === "ready" && o.students.some((s) => s.name === "Bez Grupe")).toBe(false);
    }
    expect(groupOverview(ROSTER, "")).toEqual({ kind: "notFound" });
  });
  it("says notFound for an empty roster and for a group nobody is in", () => {
    expect(groupOverview([], "G1")).toEqual({ kind: "notFound" });
    expect(groupOverview(ROSTER, "G9")).toEqual({ kind: "notFound" });
    expect(groupOverview(ROSTER, "g1")).toEqual({ kind: "notFound" });
  });
  it("shows an assignment without a title by its type or the neutral word, as N-04 does", () => {
    const o = groupOverview([student("1", "Ana Šarić", "G1", [work("x", "submitted", { workType: null })])], "G1");
    expect(o.kind === "ready" && o.assignments[0]?.label).toBe("Zadatak");
  });
  it("a student without a name is named neutrally and sorted last", () => {
    const o = groupOverview([student("1", null, "G1", []), student("2", "Ana Šarić", "G1", [])], "G1");
    expect(o.kind === "ready" && o.students.map((s) => s.name)).toEqual(["Ana Šarić", "Ime nije dostupno"]);
  });
  it("says the states in words", () => {
    expect([stateWords("notStarted"), stateWords("started"), stateWords("submitted")]).toEqual(["Nije započeto", "U tijeku", "Predano"]);
  });
  it("encodes and decodes the group name in the path", () => {
    expect(groupPath("k 1", "Grupa A/1")).toBe("/nastavnik/moji-kolegiji/k%201/grupe/Grupa%20A%2F1");
    expect(groupFromSegment("Grupa%20A%2F1")).toBe("Grupa A/1");
    expect(groupFromSegment("%E0%A4%A")).toBe("");
  });
  it("maps the roster's statuses to states; an unconfirmed notice (NAS-08) is not started, an unknown status stays unknown", () => {
    expect(stateOf(work("a", "submitted"))).toBe("submitted");
    expect(stateOf(work("a", "writing"))).toBe("started");
    expect(stateOf(work("a", "not_submitted"))).toBe("notStarted");
    expect(stateOf(work("a", "unconfirmed"))).toBe("notStarted");
    expect(stateOf(work("a", "unknown"))).toBe("unknown");
  });
  it("says everyone submitted only when there is an assignment and every state is known and submitted", () => {
    const all = (o: ReturnType<typeof groupOverview>) => o.kind === "ready" && o.allSubmitted;
    expect(all(groupOverview([student("1", "Ana Šarić", "G", [work("a", "submitted")])], "G"))).toBe(true);
    expect(all(groupOverview([student("1", "Ana Šarić", "G", [])], "G"))).toBe(false);
    expect(all(groupOverview([student("1", "Ana Šarić", "G", [work("a", "unknown")])], "G"))).toBe(false);
    expect(all(groupOverview([student("1", "Ana Šarić", "G", [work("a", "submitted")]), student("2", "Ivan Babić", "G", [work("a", "writing")])], "G"))).toBe(false);
  });
});
