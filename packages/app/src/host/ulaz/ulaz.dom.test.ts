// @vitest-environment jsdom
// BRZI-ULAZ: the entry screen leaves as soon as React has loaded; the operator's switch is read alongside, not waited for.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AppState } from "./app-state";

let answer: (state: AppState) => void = () => undefined;
vi.mock("./app-state", async (actual) => ({
  ...(await actual<typeof import("./app-state")>()),
  readAppState: () => new Promise<AppState>((done) => { answer = done; }),
}));

// The screen itself is @ductura/ui's (entry-screen.test.tsx); here only its phase matters.
vi.mock("@ductura/ui", () => ({
  EntryScreen: ({ phase }: { phase: string }) => createElement("div", { "data-ulaz": phase }),
}));

const { default: Ulaz } = await import("./Ulaz");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const host = document.createElement("div");
document.body.append(host);
afterEach(() => { act(() => root?.unmount()); root = null; host.replaceChildren(); vi.useRealTimers(); });

const render = () => {
  root = createRoot(host);
  act(() => root!.render(createElement(Ulaz, null, createElement("p", { "data-stranica": "" }, "Stranica"))));
};
const screen = () => host.querySelector("[data-ulaz]")?.getAttribute("data-ulaz") ?? null;

describe("BRZI-ULAZ: the entry screen does not wait for the server", () => {
  it("shows 100 % and leaves the page while the switch read is still pending", () => {
    vi.useFakeTimers();
    render();
    expect(screen()).toBe("spremno");
    expect(host.querySelector("[data-stranica]")).not.toBeNull();
    act(() => vi.advanceTimersByTime(480));
    expect(screen()).toBeNull();
  });

  it("comes back over the page when the late read says the app is stopped", async () => {
    render();
    await act(async () => answer({ kind: "stopped", reason: "Nadogradnja." }));
    expect(screen()).toBe("zaustavljeno");
    expect(host.querySelector("[data-stranica]")).toBeNull();
  });
});
