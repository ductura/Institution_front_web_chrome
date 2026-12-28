import { describe, expect, it } from "vitest";

import { csvCell, rosterCsv, rosterFileName, submittedCount } from "./export";
import type { RosterStudent, RosterWork } from "./model";

const w = (assignmentId: string, title: string | null, status: RosterWork["status"]): RosterWork => ({ assignmentId, title, workType: "essay", status });
const STUDENTS: RosterStudent[] = [
  { studentId: "1", name: "Ana Ogledna", group: "A", works: [w("z1", "Esej, prvi", "submitted"), w("z2", "Seminar", "writing")] },
  { studentId: "2", name: null, group: null, works: [w("z2", "Seminar", "not_submitted")] },
];

describe("roster export (NTE-KLG-1)", () => {
  it("counts submitted works out of all works; an unknown state is not submitted", () => {
    expect(submittedCount(STUDENTS[0]!)).toEqual({ submitted: 1, total: 2 });
    expect(submittedCount({ ...STUDENTS[1]!, works: [w("z", null, "unknown")] })).toEqual({ submitted: 0, total: 1 });
  });

  it("writes one row per shown student, one column per assignment, with BOM and CRLF", () => {
    const csv = rosterCsv(STUDENTS);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const rows = csv.slice(1).split("\r\n");
    expect(rows[0]).toBe('Ime i prezime,Grupa,Predano,"Esej, prvi",Seminar');
    expect(rows[1]).toBe("Ana Ogledna,A,Predano 1 od 2,Predano,U pisanju");
    expect(rows[2]).toBe("Ime nije dostupno,,Predano 0 od 1,,Nije započelo");
    expect(rows[3]).toBe("");
  });

  it("guards cells a spreadsheet would run as a formula and quotes separators", () => {
    expect(csvCell("=HYPERLINK(1)")).toBe("'=HYPERLINK(1)");
    expect(csvCell("-1")).toBe("'-1");
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell("a\nb")).toBe('"a\nb"');
  });

  it("names the file after the course without characters a system refuses", () => {
    expect(rosterFileName("Ogledni: kolegij/1")).toBe("Ogledni kolegij 1 - popis studenata.csv");
    expect(rosterFileName(undefined)).toBe("popis studenata.csv");
  });
});
