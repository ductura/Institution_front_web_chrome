import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import StatusBar from "./StatusBar";

// STUD-3 (package `bottom()`): words and the profile at the left, the text size at the right, the rest folded in "...".
describe("the student package's status bar", () => {
  const html = renderToStaticMarkup(
    <StatusBar save={{ state: "LOCAL_DURABLE", receiptSigned: false, blocked: false }} length={{ words: 462, range: null }} zoom={<b>ZOOM</b>}
      afterSave={<button data-status-act="recorded">Što se bilježi</button>} trailing={<button data-status-act="note">Poruka sebi</button>}>
      <span>ništa za provjeru</span>
    </StatusBar>,
  );
  it("says the word count and the profile at the left and keeps the text size at the right", () => {
    expect(html).toContain("462 riječi");
    expect(html).toContain("Lekta");
    expect(html.indexOf("462 riječi")).toBeLessThan(html.indexOf("ZOOM"));
  });
  it("keeps the other facts and acts, the save state in the folded part, the two acts at the right", () => {
    expect(html).toContain("Što se bilježi");
    expect(html).toContain("Poruka sebi");
    expect(html).toContain("ništa za provjeru");
    expect(html).toMatch(/aria-label="Više o stanju rada"[^>]*aria-expanded="false"|aria-expanded="false"[^>]*aria-label="Više o stanju rada"/);
    expect(html).toMatch(/<div class="[^"]*pop[^"]*" hidden="">/);
    expect(html.indexOf("ZOOM")).toBeLessThan(html.indexOf("Poruka sebi"));
    expect(html.indexOf("Poruka sebi")).toBeLessThan(html.indexOf("ništa za provjeru"));
  });
});
