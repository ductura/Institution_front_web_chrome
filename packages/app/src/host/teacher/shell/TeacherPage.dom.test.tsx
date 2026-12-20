// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { TeacherFrame } from "./TeacherPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

function render(align?: "center" | "start") {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(h(TeacherFrame, { title: "Naslov", lead: "Uvod", actions: h("button", null, "Radnja"), align })));
  return host.querySelector("button")!.parentElement as HTMLElement;
}

describe("TeacherFrame actions", () => {
  it("sit at the start, under the title, when the page is aligned to the start", () => {
    expect(render("start").getAttribute("data-align")).toBe("start");
  });

  it("stay centred by default", () => {
    expect(render().hasAttribute("data-align")).toBe(false);
  });
});
