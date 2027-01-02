// @vitest-environment jsdom
// "Moji zadaci" that does not arrive from the network says so, asks again, and keeps the focus.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";

import { lazyDesk } from "./lazy-desk";
import { homeText as t } from "./messages.hr";
import type { DeskProps } from "./TaskDesk";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve)); });

it("offers the screen again after it did not load, and gives it the focus", async () => {
  let calls = 0;
  const Desk = lazyDesk(() => (++calls === 1 ? Promise.reject(new Error("offline")) : Promise.resolve(() => h("p", null, "zaslon"))));
  const main = document.body.appendChild(document.createElement("main"));
  const root = createRoot(main);
  act(() => root.render(h(Desk, {} as DeskProps)));
  await settle();
  expect(main.textContent).toContain(t.errorHeading);
  const retry = [...main.querySelectorAll("button")].find((button) => button.textContent === t.retry);
  act(() => { retry?.click(); });
  await settle();
  expect(main.textContent).toBe("zaslon");
  expect(main.contains(document.activeElement) && document.activeElement !== main).toBe(true);
  act(() => root.unmount());
});
