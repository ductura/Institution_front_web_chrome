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
  it("draws nothing after the text size: the sample's bar has no \"Više o stanju rada\" and no scope text", () => {
    const range = renderToStaticMarkup(
      <StatusBar save={{ state: "LOCAL_DURABLE", receiptSigned: false, blocked: false }} length={{ words: 152, range: { min: 2000, max: 2500 } }} zoom={<b>ZOOM</b>} />,
    );
    expect(range).not.toContain("Više o stanju rada");
    expect(range).not.toContain("2.000");
    expect(range).not.toContain("2000");
    expect(range).toContain("152 riječi");
    expect(range).toContain("Lekta");
  });
  it("keeps the hosts of the dialogs in the page, not the buttons the sample lacks", () => {
    expect(html).not.toContain("Što se bilježi");
    expect(html).toContain("Poruka sebi");
    expect(html).toContain("ništa za provjeru");
    expect(html).not.toMatch(/aria-haspopup="true"/);
    // The save chip stays in the page for the specs that read it, but not shown.
    expect(html).toMatch(/<div hidden="" data-status-details="">/);
    expect(html.indexOf("462 riječi")).toBeLessThan(html.indexOf("ZOOM"));
  });
  it("says a read only work in the bar itself", () => {
    const locked = renderToStaticMarkup(<StatusBar save={null} readOnly length={{ words: 3, range: null }} zoom={<b>Z</b>} />);
    expect(locked).toContain("Rad je predan, tekst je zaključan");
    expect(locked).not.toContain("data-status-details");
  });  it("names the faculty profile when the data has one, else only Lekta", () => {
    const withProfile = renderToStaticMarkup(<StatusBar save={null} length={{ words: 3, range: null }} zoom={<b>Z</b>} profile="FPZG" />);
    expect(withProfile.replace(/<[^>]+>/g, "")).toContain("FPZG Lekta");
    expect(withProfile).not.toContain("·");
    expect(html).not.toContain("FPZG");
    expect(withProfile).not.toMatch(/data-status-act="(?:rules|stats)"/);
  });
});
