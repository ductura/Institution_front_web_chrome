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

it("distinguishes the default type size from a specified typeface and explains introduction headings", () => {
  const html = openDialog(derivePageFormat({ font: "Arial", facts: ["Numeracija od Uvoda"] }));
  expect(html).toMatch(/Arial <small[^>]*>iz pravila fakulteta/u);
  expect(html).toMatch(/12 pt <small[^>]*>opća vrijednost/u);
  expect(html).toContain(t.introGuide);
});

it("never describes a fallback margin as a verified measurement", () => {
  for (const fact of ["Margine vidi u uputama", "Margine 9 cm"]) {
    const format = derivePageFormat({ facts: [fact] });
    expect(format.known.margins).toBe(false);
    expect(textSize(format)).toBe("16 × 24,7 cm");
  }
});
