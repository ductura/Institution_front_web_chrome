// ED-LIST-ZAGLAVLJE: the lines above the work's title.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SheetLeadLines } from "./SheetLead";

describe("SheetLeadLines", () => {
  it("shows the kind of work and the course as two lines in plain letters", () => {
    const html = renderToStaticMarkup(<SheetLeadLines lead={{ kind: "Seminarski rad", course: "Uvod u znanstveno pisanje" }} />);
    expect(html).toContain("<span>Seminarski rad</span><span>Uvod u znanstveno pisanje</span>");
    expect(html).not.toContain("·");
  });
  it("shows only the course when the kind is not known, and nothing when neither is", () => {
    const html = renderToStaticMarkup(<SheetLeadLines lead={{ course: "Uvod u znanstveno pisanje" }} />);
    expect(html).toContain("<span>Uvod u znanstveno pisanje</span>");
    expect(html.match(/<span>/g)).toHaveLength(1);
    expect(renderToStaticMarkup(<SheetLeadLines lead={{ kind: " ", course: "" }} />)).toBe("");
    expect(renderToStaticMarkup(<SheetLeadLines lead={undefined} />)).toBe("");
  });
});
