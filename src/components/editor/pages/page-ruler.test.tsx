import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { paperSize, textSize } from "./format-text";
import { pagesMessages as t } from "./messages.hr";
import { derivePageFormat, type PageFormat } from "./page-format";
import { PageFormatDialog } from "./PageFormatDialog";

const openDialog = (format: PageFormat) =>
  renderToStaticMarkup(<PageFormatDialog format={format} onClose={() => {}} />);

it("measures the printed A4 text area, including asymmetric margins, with decimal commas", () => {
  const format = { ...derivePageFormat(), margins: { top: 2.2, bottom: 2.4, left: 3.2, right: 2.1 } };
  expect(paperSize).toBe("21 × 29,7 cm");
  expect(textSize(format)).toBe("15,7 × 25,1 cm");
  const html = openDialog(format);
  expect(html).toContain(textSize(format));
  expect(html).toContain('d="M3.2 0v2M18.9 0v2"');
  expect(html).not.toMatch(/<input|<select|<textarea/);
  expect(html).not.toContain(t.introGuide);
});

const row = (label: string, origin: string, value: string) =>
  new RegExp(`<span>${label}<small[^>]*>${origin}</small></span><b>${value}</b>`, "u");

it("distinguishes the default type size from a specified typeface and explains introduction headings", () => {
  const html = openDialog(derivePageFormat({ font: "Arial", facts: ["Numeracija od Uvoda"] }));
  expect(html).toMatch(row(t.font, t.fromRules, "Arial"));
  expect(html).toMatch(row(t.size, t.general, "12 pt"));
  expect(html).toContain(t.introGuide);
});

it("never describes a fallback margin as a verified measurement", () => {
  for (const fact of ["Margine vidi u uputama", "Margine 9 cm"]) {
    const format = derivePageFormat({ facts: [fact] });
    expect(format.known.margins).toBe(false);
    expect(textSize(format)).toBe("16 × 24,7 cm");
  }
});

it("previews the cover, contents and first body footer without changing the format", () => {
  for (const [facts, expected] of [
    [[], ["", "", "1"]],
    [["Sve stranice se numeriraju."], ["1", "2", "3"]],
    [["Numeracija od Uvoda."], ["", "", "1"]],
    [["Numeracija od Uvoda, prije toga rimski brojevi."], ["", "I", "1"]],
  ] as const) {
    const format = derivePageFormat({ facts });
    const before = JSON.stringify(format);
    const html = openDialog(format);
    expect(html).toContain(t.pageExample);
    expect(Array.from(html.matchAll(/<b data-align="center">([^<]*)<\/b>/g), (match) => match[1])).toEqual(expected);
    expect(JSON.stringify(format)).toBe(before);
  }
});

it("shows right aligned footers and both vertical margins on the example", () => {
  const format = derivePageFormat({ facts: ["Broj stranice dolje desno."] });
  const html = openDialog({ ...format, margins: { top: 2.2, bottom: 3, left: 3, right: 2 } });
  expect(html).toContain(t.pageHeader + " <strong>2,2 cm</strong>");
  expect(html).toContain(t.pageFooter + " <strong>3 cm</strong>");
  expect(html).toContain('<b data-align="right">1</b>');
  expect(html).toContain(t.noNumber);
});
