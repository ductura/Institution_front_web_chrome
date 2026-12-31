// TEH-117: an A3 or A2 drawing is checked before printing. The drawings are invented.
import { describe, expect, it } from "vitest";

import { readPdfFacts } from "../../../../../../src/components/editor/sources/proofs/pdf-facts";
import { checkLargeFormat, contrastOnWhite, sheetOf } from "./large-format";
import { fixturePdf } from "./large-format-pdf.fixture";

const pt = (mm: number) => (mm * 72) / 25.4;
const line = (x1: number, y1: number, x2: number, y2: number, widthMm: number, grey = 0) =>
  `${grey} G ${pt(widthMm)} w ${pt(x1)} ${pt(y1)} m ${pt(x2)} ${pt(y2)} l S `;
const report = async (w: number, h: number, content: string, font = false) =>
  checkLargeFormat((await readPdfFacts(fixturePdf(w, h, content, font))).pages);
const none = { lines: [], grey: [], margins: [], fonts: [] };

describe("large format check", () => {
  it("knows A3 and A2 in both orientations and nothing else", () => {
    const of = (w: number, h: number) => sheetOf({ width: pt(w), height: pt(h) });
    expect([of(297, 420), of(420, 297), of(594, 420), of(210, 297)]).toEqual(["A3", "A3", "A2", null]);
  });

  it("passes a drawing with a frame on the ISO 5457 margins and states what fitting does", async () => {
    const frame = line(20, 10, 410, 10, 0.5) + line(410, 10, 410, 287, 0.5) + line(410, 287, 20, 287, 0.13);
    const got = await report(420, 297, `1 g 0 0 ${pt(420)} ${pt(297)} re f ${frame}`);
    expect(got.failed).toEqual(none);
    expect(got.fitted).toEqual([{ name: "A3", percent: 71 }]);
  });

  it("finds a thin line, also one made thin by a transform, and a hairline", async () => {
    expect((await report(594, 420, line(30, 30, 100, 30, 0.09))).failed.lines).toEqual([1]);
    expect((await report(594, 420, `q 0.2 0 0 0.2 0 0 cm ${line(300, 300, 900, 300, 0.5)} Q`)).failed.lines).toEqual([1]);
    expect((await report(594, 420, line(30, 30, 100, 30, 0))).failed.lines).toEqual([1]);
  });

  it("finds a line and a text too light for a grey print", async () => {
    expect(contrastOnWhite("#000000")).toBeCloseTo(21);
    expect((await report(420, 297, line(30, 30, 100, 30, 0.5, 0.8))).failed.grey).toEqual([1]);
    expect((await report(420, 297, `0.9 g BT /F1 12 Tf ${pt(50)} ${pt(50)} Td (Nacrt) Tj ET`, true)).failed.grey).toEqual([1]);
  });

  it("finds content outside the margins and a font that is not embedded", async () => {
    expect((await report(420, 297, line(5, 100, 100, 100, 0.5))).failed.margins).toEqual([1]);
    expect((await report(420, 297, line(30, 100, 418, 100, 0.5))).failed.margins).toEqual([1]);
    expect((await report(420, 297, `BT /F1 12 Tf ${pt(50)} ${pt(50)} Td (Nacrt) Tj ET`, true)).failed.fonts).toEqual([1]);
  });

  it("boxes rotated text along its own direction", async () => {
    const up = (x: number, y: number) => `BT /F1 12 Tf 0 1 -1 0 ${pt(x)} ${pt(y)} Tm (Izmisljena duga kota) Tj ET`;
    expect((await report(420, 297, up(395, 100), true)).failed.margins).toEqual([]);
    expect((await report(420, 297, up(100, 270), true)).failed.margins).toEqual([1]);
  });

  it("checks no A4 page and refuses a file that is not a PDF", async () => {
    expect((await report(210, 297, line(1, 1, 100, 1, 0))).sheets).toEqual([]);
    await expect(readPdfFacts(new TextEncoder().encode("ovo nije PDF").buffer as ArrayBuffer)).rejects.toThrow();
  });
});
