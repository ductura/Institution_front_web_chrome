// @vitest-environment jsdom
// ED-PRIKAZ: the rail foot's "Prikaz" menu: the way of listing as radio items with a check on the current one, arrow keys between items.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { PrikazMenu } from "./PrikazMenu";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

function mount(props: { layout: "a" | "b" | "c"; onLayout?: (layout: "a" | "b" | "c") => void; onPicked?: () => void }) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<PrikazMenu {...props} settings={<button type="button" role="menuitem">Prilagodi panel</button>} />));
  return host;
}
const items = (host: HTMLElement) => [...host.querySelectorAll<HTMLElement>("[role^=\"menuitem\"]")];
const key = (target: Element, name: string) => act(() => { target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })); });

it("marks only the current way of listing as checked, with a check mark", () => {
  const host = mount({ layout: "b" });
  expect(host.querySelector("[role=\"menu\"]")).not.toBeNull();
  const radios = items(host).filter((item) => item.getAttribute("role") === "menuitemradio");
  expect(radios.map((item) => item.getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
  expect(radios.map((item) => item.querySelector("svg") !== null)).toEqual([false, true, false]);
});

it("moves focus with the arrow keys, Home and End, wrapping at the ends", () => {
  const host = mount({ layout: "a" });
  const all = items(host);
  all[0]!.focus();
  key(all[0]!, "ArrowDown");
  expect(document.activeElement).toBe(all[1]);
  key(all[1]!, "End");
  expect(document.activeElement).toBe(all[all.length - 1]);
  key(all[all.length - 1]!, "ArrowDown");
  expect(document.activeElement).toBe(all[0]);
  key(all[0]!, "ArrowUp");
  expect(document.activeElement).toBe(all[all.length - 1]);
  key(all[all.length - 1]!, "Home");
  expect(document.activeElement).toBe(all[0]);
});

it("reports a pick and tells the menu to close", () => {
  const onLayout = vi.fn();
  const onPicked = vi.fn();
  const host = mount({ layout: "a", onLayout, onPicked });
  act(() => items(host)[2]!.click());
  expect(onLayout).toHaveBeenCalledWith("c");
  expect(onPicked).toHaveBeenCalledTimes(1);
});
