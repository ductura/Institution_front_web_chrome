import { expect, it } from "vitest";

import { exploreCsv } from "./explore-csv";
import type { ChangeGroup } from "./panel-model";

const row = (over: Partial<ChangeGroup>): ChangeGroup =>
  ({ first: 1, last: 1, kind: "type", blockId: "a", session: 1, removed: "", inserted: "", ...over });

it("writes one line per listed row and keeps a spreadsheet from running its text as a formula (PL-3R24)", () => {
  const csv = exploreCsv([
    row({ first: 2, last: 4, inserted: "=1+1" }),
    row({ first: 5, last: 5, kind: "delete", session: null, removed: "-a, \"b\"\nc" }),
    row({ kind: "paste", inserted: "@x", removed: "\tx" }),
  ]);
  expect(csv.startsWith("\uFEFFOd promjene,Do promjene,Sesija,Vrsta,Obrisano,Uneseno\r\n")).toBe(true);
  expect(csv).toContain("\r\n2,4,1,");
  expect(csv).toContain(",'=1+1\r\n");
  expect(csv).toContain("5,5,,");
  expect(csv).toContain("\"'-a, \"\"b\"\"\nc\"");
  expect(csv).toContain(",'\tx,'@x\r\n");
  expect(csv.endsWith("\r\n")).toBe(true);
});
