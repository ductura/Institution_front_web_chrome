// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { DEMO_FAST_PATH } from "../../../../../../src/lib/i18n/demo-fast-path.hr";
import { FastPathBody } from "./FastPathPage";
import { fastPathHostText as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps a temporary reading mark on its own work only and drops it on exit", () => {
  const host = document.createElement("div");
  const students = DEMO_FAST_PATH.filter(s => s.record !== null);
  const render = () => createElement(FastPathBody, { students, hrefOf: (path: string) => path });
  const root = createRoot(host);
  const mark = () => host.querySelector<HTMLButtonElement>("button[aria-pressed]")!;
  const step = (name: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
  try {
    act(() => root.render(render()));
    expect(mark().getAttribute("aria-pressed")).toBe("false");
    act(() => mark().click());
    expect(mark().getAttribute("aria-pressed")).toBe("true");
    act(() => step(t.next).click());
    expect(mark().getAttribute("aria-pressed")).toBe("false");
    act(() => step(t.previous).click());
    expect(mark().getAttribute("aria-pressed")).toBe("true");
    act(() => root.render(null));
    act(() => root.render(render()));
    expect(mark().getAttribute("aria-pressed")).toBe("false");
  } finally { act(() => root.unmount()); }
});
