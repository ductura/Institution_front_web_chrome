// @vitest-environment jsdom
// IDE-S9: the offer to go on where another device stopped.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { offerElsewhere } from "./elsewhere";
import { ElsewhereOffer } from "./ElsewhereOffer";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const host = document.createElement("div");
const root = createRoot(host);
afterEach(() => act(async () => { root.render(null); }));

it("shows the offer of its own editor alone; each button does one thing", async () => {
  const [editor, other] = [{}, {}];
  const offer = { go: vi.fn(() => true), stay: vi.fn() };
  await act(async () => { root.render(createElement(ElsewhereOffer, { editor })); });
  await act(async () => { offerElsewhere(other, offer); });
  expect(host.textContent).toBe("");
  await act(async () => { offerElsewhere(editor, offer); });
  expect(host.querySelector("[role='status']")!.textContent).toContain("na drugom uređaju");
  const button = (name: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === name)!;
  await act(async () => { button("Nastavi ovdje").click(); });
  expect([offer.go.mock.calls.length, offer.stay.mock.calls.length]).toEqual([1, 0]);
  await act(async () => { button("Ostani").click(); });
  expect([offer.go.mock.calls.length, offer.stay.mock.calls.length]).toEqual([1, 1]);
  await act(async () => { offerElsewhere(editor, null); });
  expect(host.innerHTML).toBe("");
});
