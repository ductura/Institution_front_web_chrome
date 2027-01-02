// @vitest-environment jsdom
// A part of the signed-in page that does not arrive from the network leaves the page standing.
import { act, createElement as h, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { homeText as t } from "./student/home/messages.hr";
import { FirstVisit, TeachingDesk } from "./signed-in-parts";

const calls = vi.hoisted(() => ({ visit: 0, desk: 0 }));
vi.mock("./teacher/first-visit/FirstVisit", () => ({
  get FirstVisit() {
    if (++calls.visit === 1) throw new Error("offline");
    return () => h("p", null, "prvi posjet");
  },
}));
vi.mock("./teacher/shell/TeachingDesk", () => ({
  get TeachingDesk() {
    if (++calls.desk === 1) throw new Error("offline");
    return () => h("p", null, "radni stol");
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve)); });

function mount() {
  const main = document.body.appendChild(document.createElement("main"));
  return { main, root: createRoot(main) };
}

it("leaves the first visit out, quietly, when it does not load", async () => {
  const { main, root } = mount();
  act(() => root.render(h("div", null, "stranica", h(FirstVisit, { role: "teacher" } as ComponentProps<typeof FirstVisit>))));
  await settle();
  expect(main.textContent).toBe("stranica");
  act(() => root.unmount());
});

it("offers the teaching desk again after it did not load, and gives it the focus", async () => {
  const { main, root } = mount();
  act(() => root.render(h(TeachingDesk, {} as ComponentProps<typeof TeachingDesk>)));
  await settle();
  expect(main.textContent).toContain(t.errorHeading);
  const retry = [...main.querySelectorAll("button")].find((button) => button.textContent === t.retry);
  act(() => { retry?.click(); });
  await settle();
  expect(main.textContent).toBe("radni stol");
  expect(main.contains(document.activeElement) && document.activeElement !== main).toBe(true);
  act(() => root.unmount());
});
