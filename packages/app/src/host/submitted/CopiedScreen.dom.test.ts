// @vitest-environment jsdom
import { act, createElement as h, StrictMode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import CopiedScreen, { type CopiedPlace } from "./CopiedScreen";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root;
afterEach(() => { document.body.replaceChildren(); });

function open(strict = false) {
  const places: CopiedPlace<"sheet">[] = [], update = vi.fn(), destroy = vi.fn();
  const start = vi.fn((place: CopiedPlace<"sheet">, data: string) => {
    places.push(place);
    place.root.append(document.createTextNode(data), place.slots.sheet);
    return { update, destroy };
  });
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  const render = (data: string, name = "a") => act(() => {
    const screen = h(CopiedScreen<string, "sheet">, { name, data, start, slots: { sheet: h("p", null, "Tekst " + data) } });
    root.render(strict ? h(StrictMode, null, screen) : screen);
  });
  return { host, places, update, destroy, start, render };
}

it("starts the script once and gives it later data without a restart", () => {
  const { host, start, update, render } = open();
  render("jedan");
  expect(host.textContent).toBe("jedanTekst jedan");
  render("jedan");
  expect(update).not.toHaveBeenCalled();
  render("dva");
  expect(start).toHaveBeenCalledOnce();
  expect(update.mock.calls).toEqual([["dva"]]);
  expect(host.querySelector("p")!.textContent).toBe("Tekst dva");
});

it("stops the script when it closes and before another one starts", () => {
  const { host, places, destroy, start, render } = open();
  render("jedan");
  render("dva", "b");
  expect(destroy).toHaveBeenCalledOnce();
  expect(start).toHaveBeenCalledTimes(2);
  expect(host.textContent).toBe("dvaTekst dva");
  act(() => root.unmount());
  expect(destroy).toHaveBeenCalledTimes(2);
  expect(places.every((place) => place.signal.aborted)).toBe(true);
});

it("leaves one running copy under React's strict mode", () => {
  const { host, places, render } = open(true);
  render("jedan");
  expect(places.filter((place) => !place.signal.aborted)).toHaveLength(1);
  expect(host.textContent).toBe("jedanTekst jedan");
});
