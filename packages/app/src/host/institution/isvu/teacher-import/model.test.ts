import { describe, expect, it } from "vitest";

import { countByStatus, countsSummary, hasNewTeachers, reasonText, statusText } from "./model";

describe("teacher import model", () => {
  it("counts rows per state; an unknown state counts as unsuitable", () => {
    const c = countByStatus([{ status: "new" }, { status: "new" }, { status: "already_imported" }, { status: "unsuitable" }, { status: "something_else" }]);
    expect(c).toEqual({ new: 2, already_imported: 1, unsuitable: 2, total: 5 });
    expect(countsSummary(c)).toEqual(["Novi: 2", "Već uvezeni: 1", "Neodgovarajući: 2", "Ukupno redaka: 5"]);
  });
  it("an empty list has nothing to import", () => {
    const c = countByStatus([]);
    expect(c.total).toBe(0);
    expect(hasNewTeachers(c)).toBe(false);
    expect(hasNewTeachers(countByStatus([{ status: "already_imported" }]))).toBe(false);
    expect(hasNewTeachers(countByStatus([{ status: "new" }]))).toBe(true);
  });
  it("texts never render empty, also for inherited keys", () => {
    expect(statusText("new")).toBe("Novi nastavnik");
    expect(statusText("already_imported")).toBe("Već uvezen");
    expect(statusText("constructor")).toBe("Redak nije prihvaćen.");
    expect(reasonText("duplicate")).toBe("Redak se ponavlja u popisu.");
    expect(reasonText(null)).toBe("Redak nije prihvaćen.");
    expect(reasonText("toString")).toBe("Redak nije prihvaćen.");
  });
});
