import { describe, expect, it } from "vitest";

import { pairRows } from "./SideBySide";

const b = (change: "unchanged" | "removed" | "added", text: string) => ({ kind: "paragraph" as const, change, text });

describe("pairRows", () => {
  it("puts unchanged text on both sheets and pairs a removal with the addition after it", () => {
    const rows = pairRows([b("unchanged", "A"), b("removed", "B"), b("added", "C"), b("added", "D"), b("removed", "E")]);
    expect(rows.map((r) => [r.before?.text, r.after?.text])).toEqual([
      ["A", "A"], ["B", "C"], [undefined, "D"], ["E", undefined],
    ]);
  });

  it("puts a reworded paragraph beside itself when the one after it was deleted", () => {
    const rows = pairRows([b("removed", "Birani su iz popisa."), b("removed", "Mreža ima tri razine."), b("added", "Birani su iz javnog popisa."), b("unchanged", "Kraj.")]);
    expect(rows.map((r) => [r.before?.text, r.after?.text])).toEqual([
      ["Birani su iz popisa.", "Birani su iz javnog popisa."], ["Mreža ima tri razine.", undefined], ["Kraj.", "Kraj."],
    ]);
  });

  it("does not pair an addition with a row that already has text on the right", () => {
    const rows = pairRows([b("added", "X"), b("added", "Y")]);
    expect(rows.map((r) => [r.before?.text, r.after?.text])).toEqual([[undefined, "X"], [undefined, "Y"]]);
  });
});
