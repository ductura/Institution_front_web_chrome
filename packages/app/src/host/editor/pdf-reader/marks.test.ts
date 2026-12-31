import { describe, expect, it } from "vitest";
import { layerText, pieces, placed } from "./marks";

const runs = [
  { str: "Vlast je", x: 20, y: 40, width: 80, height: 20 },
  { str: "narodna.", x: 110, y: 40, width: 80, height: 20 },
];
const mark = (textStart: number | null, textEnd: number | null, quote: string) =>
  ({ id: "a", page: 1, paragraph: null, textStart, textEnd, quote, note: null });

describe("marks", () => {
  it("counts places in the same text the layer shows, spaces between runs included", () => {
    expect(layerText(runs)).toEqual({ text: "Vlast je narodna.", starts: [0, 9] });
  });

  it("colours only a mark whose words still stand there", () => {
    const { text } = layerText(runs);
    const here = mark(6, 16, "je narodna");
    expect(placed(text, [here, mark(0, 5, "Drugo"), mark(null, null, "Vlast"), mark(90, 99, "Vlast")])).toEqual([here]);
  });

  it("cuts a run into marked and unmarked pieces across a run boundary", () => {
    const marks = [mark(6, 16, "je narodna")];
    expect(pieces("Vlast je", 0, marks)).toEqual([{ text: "Vlast ", marked: false }, { text: "je", marked: true }]);
    expect(pieces("narodna.", 9, marks)).toEqual([{ text: "narodna", marked: true }, { text: ".", marked: false }]);
  });
});
