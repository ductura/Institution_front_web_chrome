import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { UiLocaleContext } from "../../i18n/context";
import { LinkArrow } from "./LinkArrow";

// DIZ-POVEZNICE-STRELICE: → inside Ductura, ↗ for another site in a new tab.
describe("LinkArrow", () => {
  it("marks an internal link with a decorative → and adds nothing to its name", () => {
    const html = renderToStaticMarkup(<a href="/x">Pročitaj upute<LinkArrow /></a>);
    expect(html).toContain('data-link-arrow="internal"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("visually-hidden");
  });

  it("marks an external link with ↗ and says it opens a new tab", () => {
    const html = renderToStaticMarkup(<a href="https://example.org" target="_blank" rel="noopener noreferrer">Izvor<LinkArrow external /></a>);
    expect(html).toContain('data-link-arrow="external"');
    expect(html).toContain('<span class="visually-hidden"> (otvara se u novoj kartici)</span>');
  });

  it("says it in English on an English page", () => {
    const html = renderToStaticMarkup(<UiLocaleContext.Provider value="en"><LinkArrow external /></UiLocaleContext.Provider>);
    expect(html).toContain("(opens in a new tab)");
  });
});
