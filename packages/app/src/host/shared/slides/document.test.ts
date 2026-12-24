// The reading of a saved slides revision. Invented slides only.
import { describe, expect, it } from "vitest";

import { slidesRevisionZeroDocument, slidesSnapshotText, type Slide } from "../../../../../editor-core/src/slides/index.ts";
import { parseRevisionDocument, slideTitle } from "./document.ts";

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const slide = (n: number, text: string, extra: Partial<Slide> = {}): Slide => ({
  id: id(n), layout: "titleContent", blocks: [{ type: "heading", id: id(100 + n), slot: "title", text }], ...extra,
});

describe("parseRevisionDocument", () => {
  it("accepts the exact canonical text of a slides document", async () => {
    const text = slidesSnapshotText(slidesRevisionZeroDocument());
    expect(await parseRevisionDocument(3, text)).toMatchObject({ kind: "ready", revision: 3 });
  });
  it("refuses a text that is not canonical, not slides or not valid", async () => {
    expect(await parseRevisionDocument(1, `${slidesSnapshotText(slidesRevisionZeroDocument())} `)).toEqual({ kind: "invalid" });
    expect(await parseRevisionDocument(1, '{"schemaVersion":4,"nodes":[]}')).toEqual({ kind: "invalid" });
    expect(await parseRevisionDocument(1, "nije json")).toEqual({ kind: "invalid" });
  });
});

describe("slideTitle", () => {
  it("is the title block, else the first text, else null", () => {
    expect(slideTitle(slide(1, "Naslov"))).toBe("Naslov");
    expect(slideTitle({ id: id(9), layout: "titleContent", blocks: [] })).toBeNull();
  });
});
