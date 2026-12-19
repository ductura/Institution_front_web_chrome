// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { fitVisualViewport } from "./visual-viewport";

const view = (height: number, offsetTop: number, scale = 1) => ({ height, offsetTop, scale }) as VisualViewport;

describe("fitVisualViewport (sample fitView)", () => {
  it("sets the keyboard variables from the visual viewport", () => {
    const root = document.createElement("div");
    fitVisualViewport(view(500, 10), root, 800);
    expect(root.style.getPropertyValue("--vvh")).toBe("500px");
    expect(root.style.getPropertyValue("--vvTop")).toBe("10px");
    expect(root.style.getPropertyValue("--modalBottom")).toBe("290px");
  });
  it("leaves them alone while pinch-zoomed", () => {
    const root = document.createElement("div");
    fitVisualViewport(view(500, 0, 2), root, 800);
    expect(root.style.getPropertyValue("--vvh")).toBe("");
  });
});
