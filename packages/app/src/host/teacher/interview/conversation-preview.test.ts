import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { ConversationLinks } from "./ConversationLinks";
import { conversationLinks as text } from "./conversation-links.messages.hr";

it("keeps the dormant view empty without a preview and shows only a neutral pause when stopped", () => {
  expect(renderToStaticMarkup(h(ConversationLinks, { preview: null }))).toBe("");
  expect(renderToStaticMarkup(h(ConversationLinks, { preview: { kind: "paused" } }))).toBe(`<p>${text.paused}</p>`);
  const links = vi.fn(() => []);
  expect(renderToStaticMarkup(h(ConversationLinks, { preview: { kind: "example", read: { links } } }))).toBe("");
  expect(links).toHaveBeenCalledOnce();
});
