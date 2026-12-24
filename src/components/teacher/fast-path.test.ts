import { describe, expect, it } from "vitest";

import { DEMO_FAST_PATH } from "@/lib/i18n/demo-fast-path.hr";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { findForbiddenTerms } from "../../../scripts/forbidden-terms/terms";
import { bySurname, compareHr, fastPathLines, fullName, textRuns, type FastPathStudent } from "./fast-path";
import { fastPathControlsHr } from "./fast-path/messages.hr";

const t = messagesHr.fastPath;

// Invented names only.
function student(givenName: string | null, surname: string | null, id = `${givenName}-${surname}`): FastPathStudent {
  return { id, givenName, surname, documentId: null, work: "writing", lastChangeAt: null, record: null };
}

describe("bySurname (I1, D-80)", () => {
  it("follows the Croatian alphabet: c č ć d dž đ, l lj, n nj, s š, z ž", () => {
    const surnames = ["Žabić", "Zubić", "Šarić", "Sabić", "Njivić", "Nović", "Ljubić", "Lukić", "Đakić", "Džakić", "Dukić", "Ćakić", "Čakić", "Cakić"];
    expect(bySurname(surnames.map((s) => student("Ana", s))).map((s) => s.surname)).toEqual([
      "Cakić", "Čakić", "Ćakić", "Dukić", "Džakić", "Đakić", "Lukić", "Ljubić", "Nović", "Njivić", "Sabić", "Šarić", "Zubić", "Žabić",
    ]);
  });

  it("ignores case, then orders by given name, then by id", () => {
    const list = [student("Marko", "čakić", "2"), student("Ana", "Čakić", "3"), student("Ana", "Čakić", "1"), student("Iva", "Babić")];
    expect(bySurname(list).map((s) => s.id)).toEqual(["Iva-Babić", "1", "3", "2"]);
  });

  it("does not depend on the order it is given and leaves the input alone", () => {
    const list = [student("A", "Šarić"), student("B", "Babić"), student("C", "Ćakić")];
    const copy = [...list];
    expect(bySurname(list)).toEqual(bySurname([...list].reverse()));
    expect(list).toEqual(copy);
  });

  it("puts students without a name last, by id, whatever the order given (#757 D1)", () => {
    const list = [student(null, null, "z"), student("Iva", "Žabić"), student(null, null, "a"), student("Ana", "Babić")];
    const ids = bySurname(list).map((s) => s.id);
    expect(ids).toEqual(["Ana-Babić", "Iva-Žabić", "a", "z"]);
    expect(bySurname([...list].reverse()).map((s) => s.id)).toEqual(ids);
    expect(fullName(list[0]!)).toBe(t.unnamed);
  });

  it("agrees with the host's Croatian collation on the demo names where the host has it", () => {
    const names = DEMO_FAST_PATH.map((s) => s.surname!);
    const ours = [...names].sort(compareHr);
    const intl = [...names].sort(new Intl.Collator("hr").compare);
    expect(ours).toEqual(intl);
  });
});

describe("lines (I2)", () => {
  const withPaste = DEMO_FAST_PATH.find((s) => s.record && s.record.pastesWithoutSource > 0)!;
  const without = DEMO_FAST_PATH.find((s) => s.record && s.record.pastesWithoutSource === 0)!;

  it("gives the last change, the pastes and the state of the record, and no revision or declaration line (#757 O2, O3)", () => {
    const lines = fastPathLines(withPaste, withPaste.record!);
    expect(lines.map((l) => l.key)).toEqual(["lastChange", "pastes", "record"]);
    expect(lines[0]!.value).toBe("17. listopada 2026. u 10:42");
    expect(lines[1]!.value).toBe("3");
    expect(lines[2]!.value).toBe(messagesHr.summary.recordState.has_gaps);
    expect(fastPathLines(without, without.record!)[1]!.value).toBe(t.none);
  });

  it("has no percentage and no forbidden word in any line or label", () => {
    for (const s of DEMO_FAST_PATH) {
      if (!s.record) continue;
      for (const line of fastPathLines(s, s.record)) {
        expect(`${line.label} ${line.value}`).not.toMatch(/%|posto/);
        expect(findForbiddenTerms(`${line.label} ${line.value}`)).toEqual([]);
      }
    }
  });
});

describe("block kinds (F-150 point 1, E1)", () => {
  const blocks = [
    { kind: "heading", text: "Uvod" },
    { kind: "bulletItem", text: "prva stavka" },
    { kind: "bulletItem", text: "druga stavka" },
    { kind: "paragraph", text: "Odlomak između." },
    { kind: "quote", text: "prvi red navoda" },
    { kind: "quote", text: "drugi red navoda" },
    { kind: "bulletItem", text: "nova lista" },
  ] as const;

  it("groups consecutive items into one list and consecutive quotes into one quote", () => {
    expect(textRuns(blocks)).toEqual([
      { kind: "heading", texts: ["Uvod"] },
      { kind: "bulletItem", texts: ["prva stavka", "druga stavka"] },
      { kind: "paragraph", texts: ["Odlomak između."] },
      { kind: "quote", texts: ["prvi red navoda", "drugi red navoda"] },
      { kind: "bulletItem", texts: ["nova lista"] },
    ]);
    // Headings and paragraphs never merge.
    expect(textRuns([{ kind: "paragraph", text: "a" }, { kind: "paragraph", text: "b" }])).toHaveLength(2);
    expect(textRuns([])).toEqual([]);
  });
});

describe("text coverage", () => {
  it("scans the demo data and both message catalogs for forbidden terms", () => {
    expect(findForbiddenTerms(JSON.stringify(DEMO_FAST_PATH))).toEqual([]);
    expect(findForbiddenTerms(JSON.stringify(t))).toEqual([]);
    expect(findForbiddenTerms(JSON.stringify(fastPathControlsHr))).toEqual([]);
  });
});
