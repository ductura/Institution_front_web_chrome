import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EntryScreen, type EntryPhase } from "./EntryScreen";

// Invented texts and reason; the real ones come from the app's catalogue.
const render = (phase: EntryPhase, reason?: string) =>
  renderToStaticMarkup(
    <EntryScreen
      phase={phase}
      loadingLabel="Učitavanje"
      slowNote="Traje dulje"
      stoppedTitle="Zaustavljeno"
      stoppedBody="Pokušajte kasnije"
      reasonLabel="Razlog:"
      reason={reason}
    />,
  );

describe("entry screen (DIZ-ULAZ-D)", () => {
  it("while it fills it is a named status, with the D and no heading", () => {
    const html = render("puni");
    expect(html).toContain('data-ulaz="puni"');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-label="Učitavanje"');
    expect(html).toContain("Traje dulje");
    expect(html).not.toContain("<h1");
    expect(html.match(/<svg/g)).toHaveLength(2);
  });

  it("ready, it only fades: hidden from assistive technology and no second status", () => {
    const html = render("spremno");
    expect(html).toContain('data-ulaz="spremno"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('role="status"');
    expect(html).not.toContain("aria-label=");
  });

  it("stopped, it has one h1, the note and the reason, and is no status", () => {
    const html = render("zaustavljeno", "Izmišljeno održavanje");
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html).toContain("Zaustavljeno");
    expect(html).toContain("Pokušajte kasnije");
    expect(html).toContain("<strong>Razlog:</strong> Izmišljeno održavanje");
    expect(html).not.toContain('role="status"');
    expect(html).not.toContain("Traje dulje");
  });

  it("stopped without a reason shows no reason line", () => {
    expect(render("zaustavljeno")).not.toContain("Razlog:");
  });
});
