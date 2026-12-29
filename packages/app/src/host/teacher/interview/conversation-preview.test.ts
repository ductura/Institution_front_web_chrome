import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { ConversationLinks } from "./ConversationLinks";
import { conversationLinks as text } from "./conversation-links.messages.hr";
import { conversationReview } from "./conversation-review";

it("keeps the dormant view empty without a preview and shows only a neutral pause when stopped", () => {
  expect(renderToStaticMarkup(h(ConversationLinks, { preview: null }))).toBe("");
  const links = vi.fn(() => []);
  const review = conversationReview(3, { version: 3, kind: "approved", card: "Opis", notice: "Obavijest" });
  const read = { links, boundTo: (view: AbortSignal) => view === review.signal };
  const render = () => renderToStaticMarkup(h(ConversationLinks, { preview: { review, read } }));
  expect(render()).toBe("");
  expect(links).toHaveBeenCalledOnce();
  review.update({ version: 3, kind: "paused", notice: "Privatno" });
  expect(render()).toBe(`<span role="status" aria-atomic="true">${text.paused}</span>`);
  expect(links).toHaveBeenCalledOnce();
});
