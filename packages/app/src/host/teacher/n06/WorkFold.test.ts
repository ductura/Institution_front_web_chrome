import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import WorkFold from "./WorkFold";
import { workFrameMessages as text } from "./messages.hr";

describe("WorkFold", () => {
  it("starts closed, names its cards in the summary and keeps them in the page", () => {
    const html = renderToStaticMarkup(h(WorkFold, { summary: text.foldTools, children: h("section", null, h("h2", null, "Kartica")) }));
    expect(html).toMatch(/^<details class="[^"]+"><summary>/);
    expect(html).not.toContain(" open");
    expect(html).toContain(`<summary>${text.foldTools}</summary>`);
    expect(html).toContain("<h2>Kartica</h2>");
  });
});
