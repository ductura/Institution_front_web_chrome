// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { bindVisualViewport, fitVisualViewport } from "./visual-viewport";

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

describe("bindVisualViewport", () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it("fits each surface immediately and detaches only the closing dialog", () => {
    const viewport = Object.assign(new EventTarget(), { height: 500, offsetTop: 10, scale: 1 });
    vi.stubGlobal("visualViewport", viewport);
    vi.stubGlobal("innerHeight", 800);
    const editor = document.createElement("div");
    const dialog = document.createElement("dialog");
    const stopEditor = bindVisualViewport(editor);
    const stopDialog = bindVisualViewport(dialog);
    expect(dialog.style.getPropertyValue("--modalBottom")).toBe("290px");
    viewport.height = 400;
    viewport.dispatchEvent(new Event("resize"));
    expect(dialog.style.getPropertyValue("--vvh")).toBe("400px");
    viewport.offsetTop = 24;
    viewport.dispatchEvent(new Event("scroll"));
    expect(dialog.style.getPropertyValue("--vvTop")).toBe("24px");
    stopDialog();
    vi.stubGlobal("innerHeight", 600);
    viewport.dispatchEvent(new Event("resize"));
    viewport.dispatchEvent(new Event("scroll"));
    expect(editor.style.getPropertyValue("--modalBottom")).toBe("176px");
    expect(dialog.style.length).toBe(0);
    stopEditor();
    expect(editor.style.length).toBe(0);
  });

  it("leaves existing styles untouched without a visual viewport", () => {
    vi.stubGlobal("visualViewport", null);
    const dialog = document.createElement("dialog");
    dialog.style.setProperty("--vvh", "100dvh");
    const stop = bindVisualViewport(dialog);
    stop();
    expect(dialog.style.getPropertyValue("--vvh")).toBe("100dvh");
  });
});
