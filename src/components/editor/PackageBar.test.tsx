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
  it("keeps the other facts and the two acts in the folded part, after the text size at the right", () => {
    expect(html).toContain("Što se bilježi");
    expect(html).toContain("Poruka sebi");
    expect(html).toContain("ništa za provjeru");
    expect(html).toMatch(/aria-label="Više o stanju rada"[^>]*aria-expanded="false"|aria-expanded="false"[^>]*aria-label="Više o stanju rada"/);
    expect(html).toMatch(/<div class="[^"]*pop[^"]*" hidden="">/);
    expect(html.indexOf("ZOOM")).toBeLessThan(html.indexOf("ništa za provjeru"));
    expect(html.indexOf("ništa za provjeru")).toBeLessThan(html.indexOf("Što se bilježi"));
    expect(html.indexOf("Što se bilježi")).toBeLessThan(html.indexOf("Poruka sebi"));
  });
  it("names the faculty profile when the data has one, else only Lekta", () => {
    const withProfile = renderToStaticMarkup(<StatusBar save={null} length={{ words: 3, range: null }} zoom={<b>Z</b>} profile="FPZG" />);
    expect(withProfile.replace(/<[^>]+>/g, "")).toContain("FPZG Lekta");
    expect(withProfile).not.toContain("·");
    expect(html).not.toContain("FPZG");
    expect(withProfile).not.toMatch(/data-status-act="(?:rules|stats)"/);
  });
});
