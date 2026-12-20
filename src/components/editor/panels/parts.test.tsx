import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { DEMO_WORK } from "@/lib/i18n/demo-work.hr";

import { WorkPanel } from "../SidePanels";
import { Empty, Entry, InfoBox, Note, Stack, State, TitleRow } from "./parts";

describe("panel parts (ED-OGL-5)", () => {
  it("renders an entry as a button only when it has a handler", () => {
    const plain = renderToStaticMarkup(<Entry title="Naslov" hint="Podnaslov" end={<State state="approved">Odobreno</State>} />);
    expect(plain).not.toContain("<button");
    expect(plain).toContain("Podnaslov");
    const action = renderToStaticMarkup(<Entry title="Naslov" onClick={() => undefined} />);
    expect(action).toContain('<button type="button"');
  });

  it("renders the title row, info box, note and empty line as text", () => {
    const html = renderToStaticMarkup(
      <Stack><TitleRow title="Izvori" /><InfoBox title="Uputa"><p>Tekst</p></InfoBox><Note>Napomena</Note><Empty>Nema</Empty></Stack>,
    );
    for (const text of ["Izvori", "Uputa", "Tekst", "Napomena", "Nema"]) expect(html).toContain(text);
  });

  it("puts no dot character in the Rad panel's text or labels", () => {
    const html = renderToStaticMarkup(<WorkPanel load={{ kind: "ready", value: DEMO_WORK }} />);
    expect(html).not.toContain("·");
  });
});
