// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";

import { annotate } from "./annotate";
import { el } from "./How";

// QA-JAVNA-CSP: style-src 'self' refuses an inline <style> element and a style
// attribute set through setAttribute; the CSSOM is allowed.
afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("styles under the page policy (QA-JAVNA-CSP)", () => {
  it("annotate adds no inline <style> element for rough-notation's keyframes", () => {
    const span = document.createElement("span");
    document.body.append(span);
    annotate(span, { type: "underline" });
    expect(document.querySelectorAll("style")).toHaveLength(0);
  });

  it("el sets a style through the CSSOM, never as an attribute", () => {
    const set = vi.spyOn(Element.prototype, "setAttribute");
    const text = el("text", { x: 1, style: "font-family: var(--ff-mono)" }) as SVGElement;
    expect(set.mock.calls.map(([k]) => k)).toEqual(["x"]);
    expect(text.style.getPropertyValue("font-family")).toBe("var(--ff-mono)");
  });
});
