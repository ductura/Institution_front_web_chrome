// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useReviewTypography } from "./ReviewTypography";

function Review() {
  const { controls, manuscript } = useReviewTypography();
  return h("div", null, controls, h("article", manuscript, h("p", { "data-node-id": "p1" }, "Ogledni tekst")));
}

let root: Root;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function choose(index: number, value: string) {
  const select = document.querySelectorAll("select")[index]!;
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

it("restores the teacher's sample font and spacing without editing text or the app theme", () => {
  act(() => root.render(h(Review)));
  const paragraph = document.querySelector("p")!;
  const before = paragraph.outerHTML;
  const theme = document.documentElement.dataset.theme;
  choose(0, "Instrument");
  choose(1, "1.85");
  expect(paragraph.outerHTML).toBe(before);
  expect(document.documentElement.dataset.theme).toBe(theme);
  act(() => root.render(null));
  act(() => root.render(h(Review)));
  const article = document.querySelector("article")!;
  expect(article.dataset.reviewFont).toBe("Instrument");
  expect(article.dataset.reviewLine).toBe("1.85");
  choose(0, "");
  expect(article.hasAttribute("data-review-font")).toBe(false);
  expect(article.dataset.reviewLine).toBe("1.85");
  choose(1, "");
  expect(article.hasAttribute("data-review-line")).toBe(false);
});

it("rejects unknown choices and keeps working with blocked storage", () => {
  vi.stubGlobal("localStorage", {
    getItem: () => JSON.stringify({ font: "unknown", line: "0" }),
    setItem: () => { throw new Error("blocked"); },
  });
  act(() => root.render(h(Review)));
  const article = document.querySelector("article")!;
  expect(article.hasAttribute("data-review-font")).toBe(false);
  expect(article.hasAttribute("data-review-line")).toBe(false);
  choose(0, "Georgia");
  choose(1, "1.67");
  expect(article.dataset.reviewFont).toBe("Georgia");
  expect(article.dataset.reviewLine).toBe("1.67");
});
