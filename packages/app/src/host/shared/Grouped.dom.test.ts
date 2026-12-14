// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { Grouped } from "./Grouped";
import { parseAppearance } from "../settings/display/Appearance";

it("keeps all entries closed by default, groups equal names by course ID and remembers flat view", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  localStorage.clear();
  const list = h(Grouped<string>, {
    items: ["a", "b", "a"],
    label: "Po kolegiju",
    scope: "demo",
    identity: (id) => id,
    by: () => "Kolegij",
    children: (items) => h("p", null, items.join("")),
  });
  await act(async () => root.render(list));
  expect(host.querySelectorAll("[aria-expanded=false]")).toHaveLength(2);
  expect(host.querySelectorAll("[hidden] p")).toHaveLength(2);
  await act(async () => host.querySelector("button")!.click());
  expect(host.querySelectorAll("[hidden] p")).toHaveLength(0);
  const select = host.querySelector("select")!;
  await act(async () => {
    select.value = "flat";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(host.querySelector("p")?.textContent).toBe("aba");
  await act(async () => root.render(null));
  await act(async () => root.render(list));
  expect(host.querySelector("select")?.value).toBe("flat");
  await act(async () => root.unmount());
  localStorage.clear();
});
it("validates stored preferences without overwriting an existing theme", () => {
  expect(parseAppearance(null).theme).toBe("dark");
  expect(parseAppearance("{", "light").theme).toBe("light");
  expect(parseAppearance('{"look":"Glass","size":9,"face":"not-a-face"}')).toMatchObject({
    look: "Glass",
    size: 1,
    face: "Ductura",
  });
});
