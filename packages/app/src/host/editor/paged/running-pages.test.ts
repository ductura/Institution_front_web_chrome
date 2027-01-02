import { describe, expect, it } from "vitest";

import { gutterCm, runningPages, type SectionHeading } from "./running-pages";
import { formOf, sectionFrom, setPlace } from "./running-form";

const heading = (pos: number, text: string, section: SectionHeading["section"] = null, level = 1): SectionHeading => ({ pos, text, level, section });
const drawn = (pages: number, ...at: number[]) => ({ pages, breaks: at.map((pos, i) => ({ pos, page: i + 2 })), labels: Array.from({ length: pages }, (_, i) => i + 1) });
const pageOf = [{ type: "text", text: "Stranica " }, { type: "pageNumber" }, { type: "text", text: " od " }, { type: "pageCount" }] as const;

describe("ED-POB-123: running head and foot of the drawn pages", () => {
  it("leaves a work without sections as it was", () => {
    expect(runningPages([heading(0, "Uvod")], drawn(2, 10), 0)).toBeNull();
  });

  it("prints the chapter of each page and X of Y, counting the pages ahead of the text", () => {
    const out = runningPages([
      heading(0, "Uvod", { headers: { default: { left: [{ type: "chapter" }] } }, footers: { default: { center: [...pageOf] } } }),
      heading(20, "Rezultati"),
    ], drawn(3, 10, 20), 1)!;
    expect(out.running.map((p) => p.header?.[0])).toEqual(["Uvod", "Uvod", "Rezultati"]);
    expect(out.running[0]!.footer?.[1]).toBe("Stranica 1 od 4");
  });

  it("gives the first page of a section and the even pages their own lines", () => {
    const out = runningPages([
      heading(0, "Uvod", { headers: {
        default: { right: [{ type: "text", text: "neparna" }] },
        even: { right: [{ type: "text", text: "parna" }] },
        first: {},
      } }),
    ], drawn(3, 10, 20), 0)!;
    expect(out.running.map((p) => p.header?.[2])).toEqual(["", "parna", "neparna"]);
    expect(out.running[0]!.footer).toBeNull();
  });

  it("goes on with the section before where a key is absent, and starts and writes the numbers as set", () => {
    const out = runningPages([
      heading(0, "Predgovor", { headers: { default: { left: [{ type: "text", text: "A" }] } }, pageNumbering: { format: "lowerRoman" } }),
      heading(20, "Uvod", { pageNumbering: { format: "decimal", start: 1 } }),
    ], drawn(4, 10, 20, 30), 0)!;
    expect(out.labels).toEqual(["i", "ii", "1", "2"]);
    expect(out.running.map((p) => p.header?.[0])).toEqual(["A", "A", "A", "A"]);
  });

  it("reads the binding edge in centimetres", () => {
    expect(gutterCm([heading(0, "Uvod", { gutter: 567 })])).toBe(1);
    expect(gutterCm([heading(0, "Uvod")])).toBe(0);
  });
});

describe("ED-POB-123: the dialog's fields", () => {
  it("round-trips a section and keeps what it does not edit", () => {
    const section = {
      headers: { default: { left: [{ type: "chapter" as const }], right: [{ type: "text" as const, text: "Rad" }] }, first: {} },
      footers: { default: { center: [...pageOf] }, even: { left: [{ type: "pageNumber" as const }, { type: "chapter" as const }] } },
      gutter: 567, orientation: "landscape" as const,
    };
    expect(sectionFrom(section, formOf(section))).toEqual(section);
  });

  it("writes nothing for an untouched heading and refuses too wide a binding edge", () => {
    const form = formOf(null);
    expect(sectionFrom(null, form)).toBeNull();
    expect(sectionFrom(null, { ...form, gutter: "9" })).toBeUndefined();
    expect(sectionFrom(null, { ...form, gutter: "1,5" })).toEqual({ gutter: 851 });
    const headers = setPlace({ ...form.headers, own: true }, "default", 1, { choice: "pageOf" });
    expect(sectionFrom(null, { ...form, headers })).toEqual({ headers: { default: { center: pageOf } } });
  });

  it("writes, clears and refuses the page numbering and orientation", () => {
    const form = formOf(null);
    const set = sectionFrom(null, { ...form, numbering: "lowerRoman", start: "3", orientation: "landscape" });
    expect(set).toEqual({ pageNumbering: { format: "lowerRoman", start: 3 }, orientation: "landscape" });
    expect(sectionFrom(set!, { ...formOf(set!), numbering: "", start: "", orientation: "" })).toBeNull();
    expect(sectionFrom(null, { ...form, start: "5" })).toEqual({ pageNumbering: { format: "decimal", start: 5 } });
    for (const start of ["0", "1,5", "x", "40000"]) expect(sectionFrom(null, { ...form, start })).toBeUndefined();
  });
});
