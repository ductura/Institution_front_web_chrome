// NF-N-IZVOZ-WEB: the address and the wording of the status export. Invented ids only.
import { describe, expect, it } from "vitest";

import { exportCourses, statusExportPath } from "./export";
import { n17Messages as text } from "./messages.hr";

describe("status export path", () => {
  it("takes the path of each route from the contract, with the format as the query", () => {
    expect(statusExportPath("assignment", "a-1", "csv")).toBe("/api/v1/teacher/assignments/a-1/status-export?format=csv");
    expect(statusExportPath("assignment", "a-1", "xlsx")).toBe("/api/v1/teacher/assignments/a-1/status-export?format=xlsx");
    expect(statusExportPath("course", "k-1", "csv")).toBe("/api/v1/teacher/courses/k-1/status-export?format=csv");
    expect(statusExportPath("course", "k-1", "xlsx")).toBe("/api/v1/teacher/courses/k-1/status-export?format=xlsx");
  });

  it("encodes the id and gives no path for a blank id or an unknown format", () => {
    expect(statusExportPath("course", "k/1 ?", "csv")).toBe("/api/v1/teacher/courses/k%2F1%20%3F/status-export?format=csv");
    expect(statusExportPath("course", "  ", "csv")).toBeNull();
    expect(statusExportPath("assignment", "", "xlsx")).toBeNull();
    expect(statusExportPath("assignment", "a-1", "pdf" as never)).toBeNull();
  });
});

describe("export courses", () => {
  it("lists each course once, alphabetically, and skips cards without a course id", () => {
    const cards = [
      { courseId: "k-2", courseName: "Žurnalistika" },
      { courseId: "k-1", courseName: "Čitanje medija" },
      { courseId: "k-2", courseName: "Žurnalistika" },
      { courseName: "Bez kolegija" },
      { courseId: "", courseName: "Prazan" },
      { courseId: "k-3", courseName: "Analiza" },
    ];
    expect(exportCourses(cards)).toEqual([{ id: "k-3", name: "Analiza" }, { id: "k-1", name: "Čitanje medija" }, { id: "k-2", name: "Žurnalistika" }]);
    expect(exportCourses([])).toEqual([]);
  });
});

describe("export messages", () => {
  it("names the two buttons and warns about personal data kept by the faculty's rules", () => {
    expect(text.export.csv).toBe("Preuzmi CSV");
    expect(text.export.excel).toBe("Preuzmi Excel");
    expect(text.export.notice).toBe("Datoteka sadrži osobne podatke studenata i čuva se po pravilima fakulteta.");
  });

  it("starts each accessible name with the visible text, then names the target", () => {
    expect(text.export.csvFor("Esej")).toBe("Preuzmi CSV: Esej");
    expect(text.export.excelFor("Esej")).toBe("Preuzmi Excel: Esej");
    expect(text.export.taskGroup("Esej")).toBe("Izvoz stanja predaja: Esej");
    expect(text.export.courseGroup("Kolegij A")).toBe("Izvoz stanja predaja za kolegij: Kolegij A");
  });

  it("holds no ranking, colour or timing word", () => {
    const all = JSON.stringify([text.export.csv, text.export.excel, text.export.notice, text.export.coursesHeading, text.export.taskGroup("x"), text.export.courseGroup("x")]);
    expect(all).not.toMatch(/crven|zelen|sumnjiv|poredak|rang|minut|sekund|ritam|\bAI\b/i);
  });
});
