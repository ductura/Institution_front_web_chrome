// ED-CIJELI: the prototype has one "Stanje literature" (right.js vSrc, `srcMore`). Where the host draws its own card,
// the list leaves its summary out; elsewhere it keeps it. Every source is invented.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { messagesHr } from "@/lib/i18n/messages.hr";

import SourceList from "./SourceList";

const t = messagesHr.workspace.sources.list;
const items = [
  { id: "a", entry: "Ogledni Autor (2020). Ogledna knjiga.", cited: true },
  { id: "b", entry: "Druga Autorica (2021). Ogledni članak.", cited: false },
];
const draw = (summaryElsewhere?: boolean) =>
  renderToStaticMarkup(createElement(SourceList, { items, editable: true, onCite: () => undefined, ...(summaryElsewhere ? { summaryElsewhere } : {}) }));

describe("SourceList empty text and details button", () => {
  it("says the host's text for a work without sources, the shared one otherwise", () => {
    const none = (emptyText?: string) => renderToStaticMarkup(createElement(SourceList, { items: [], editable: true, onCite: () => undefined, ...(emptyText ? { emptyText } : {}) }));
    expect(none()).toContain(t.none);
    expect(none("Još nema spremljenih izvora.")).toContain("Još nema spremljenih izvora.");
    expect(none("Još nema spremljenih izvora.")).not.toContain(t.none);
  });
  it("offers Detalji as a window and keeps the row's actions out of the list until it is open", () => {
    const html = renderToStaticMarkup(createElement(SourceList, { items, editable: true, onCite: () => undefined, rowActions: () => createElement("button", null, "Uredi") }));
    expect(html).toContain('aria-haspopup="dialog"');
    expect(html).not.toContain("aria-expanded");
    expect(html).not.toContain(">Uredi<");
  });
});

describe("SourceList summary", () => {
  it("shows its own summary by default", () => {
    expect(draw()).toContain(`<summary>${t.review}</summary>`);
  });
  it("leaves it out where the host draws Stanje literature", () => {
    const html = draw(true);
    expect(html).not.toContain(`<summary>${t.review}</summary>`);
    expect(html).toContain(t.cited.replace("{n}", "1"));
  });
});
