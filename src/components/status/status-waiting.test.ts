import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { messagesHr } from "@/lib/i18n/messages.hr";

import StatusBoard from "./StatusBoard";

// QA-JAVNA-TEKST: the server render of /stanje says what to expect instead of an endless "loading".
describe("StatusBoard on the server", () => {
  it("renders the waiting sentence, not the loading text", () => {
    const html = renderToStaticMarkup(h(StatusBoard));
    expect(html).toContain(messagesHr.statusPage.waiting);
    expect(html).not.toContain(messagesHr.statusPage.loading);
    expect(html).not.toContain('aria-busy="true"');
  });
});
