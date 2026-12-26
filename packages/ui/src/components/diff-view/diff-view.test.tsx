import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { DiffView } from "./DiffView";

it("exposes change labels and escapes document text", () => {
  const html = renderToStaticMarkup(<DiffView parts={[
    { kind: "removed", text: "Stari vrt." },
    { kind: "same", text: "\n" },
    { kind: "added", text: "<Novi vrt>" },
  ]} />);
  expect(html).toMatch(/<del[^>]*>.*Uklonjeno: .*Stari vrt\.<\/del>/);
  expect(html).toMatch(/<ins[^>]*>.*Dodano: .*&lt;Novi vrt&gt;<\/ins>/);
  expect(html).toContain("</del>\n<ins");
});

it("shows the empty state for identical versions", () => {
  expect(renderToStaticMarkup(<DiffView parts={[{ kind: "same", text: "Isti vrt." }]} />))
    .toContain('role="status">Nema promjena.');
});

it("says how much was added and removed, and never names a kind that had nothing", () => {
  const html = renderToStaticMarkup(<DiffView parts={[{ kind: "removed", text: "Stari vrt." }]} counts={{ removed: "1 odlomak" }} />);
  const legend = /<p[^>]*data-diff-legend[^>]*>.*?<\/p>/.exec(html)![0];
  expect(legend).toContain("Uklonjeno");
  expect(legend).toContain("1 odlomak");
  expect(legend).not.toContain("Dodano");
  expect(legend).not.toContain("aria-hidden");
});
