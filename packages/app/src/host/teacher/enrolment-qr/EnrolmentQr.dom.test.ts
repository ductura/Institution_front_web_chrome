// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EnrolmentQr } from "./EnrolmentQr";
import { enrolmentQrMessages as t } from "./messages.hr";

vi.mock("../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });

function render(code: string, origin = "https://ductura.example") {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(createElement(EnrolmentQr, { code, origin })));
  return host;
}

describe("EnrolmentQr", () => {
  it("draws the QR only after the teacher asks, and hides it again", () => {
    const host = render("ABCD-1234");
    expect(host.querySelector("svg")).toBeNull();
    act(() => host.querySelector("button")?.click());
    const svg = host.querySelector("svg");
    expect(svg?.getAttribute("aria-label")).toBe(t.alt);
    expect(svg?.querySelector("path")?.getAttribute("d")?.length).toBeGreaterThan(100);
    act(() => host.querySelector("button")?.click());
    expect(host.querySelector("svg")).toBeNull();
  });
  it("says so, and draws nothing, when there is no link to encode", () => {
    const host = render("ABCD-1234", "");
    expect(host.querySelector("svg")).toBeNull();
    expect(host.querySelector("button")).toBeNull();
    expect(host.textContent).toContain(t.unavailable);
  });
});
