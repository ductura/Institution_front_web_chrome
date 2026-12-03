// ED-CIJELI: the prototype has one "Stanje literature" (right.js vSrc, `srcMore`). Where the host draws its own card,
// the list leaves its summary out; elsewhere it keeps it. Every source is invented.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { messagesHr } from "@/lib/i18n/messages.hr";

import SourceList from "./SourceList";

const t = messagesHr.workspace.sources.list;
const items = [
  { id: "a", entry: "Izmišljeni Autor (2020). Izmišljena knjiga.", cited: true },
  { id: "b", entry: "Druga Autorica (2021). Izmišljeni članak.", cited: false },
];
const draw = (summaryElsewhere?: boolean) =>
  renderToStaticMarkup(createElement(SourceList, { items, editable: true, onCite: () => undefined, ...(summaryElsewhere ? { summaryElsewhere } : {}) }));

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
