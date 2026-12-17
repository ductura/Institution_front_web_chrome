// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { messagesHr } from "../../../../../../src/lib/i18n/messages.hr";

import { Preview } from "./Preview";

// DIZ-JAVNA-DORADE B: the example editor on the public page. The demonstration starts and stops on request, the
// visitor's text is asked about before it is overwritten, one sentence is the same in both views, nothing is sent.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const d = messagesHr.landing.preview.demo;
const SENTENCE = "Moja probna rečenica za primjer.";

let host: HTMLDivElement;
let root: Root;
let fetchSpy: ReturnType<typeof vi.fn>;

const x = (k: string) => host.querySelector<HTMLElement>(`[data-x="${k}"]`)!;
const click = async (el: HTMLElement) => {
  await act(async () => el.click());
};
const type = async (text: string) => {
  const w = x("writing");
  await act(async () => {
    w.lastElementChild!.append(text);
    w.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const toggleTo = async (p: "student" | "teacher") =>
  click(host.querySelector<HTMLElement>(`[data-p="${p}"]`)!);

beforeEach(async () => {
  vi.useFakeTimers();
  fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(createElement(Preview)));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the example editor on the public page", () => {
  it("does not play by itself, starts on request and stops on request", async () => {
    const before = x("writing").textContent;
    await act(async () => void vi.advanceTimersByTime(5000));
    expect(x("writing").textContent).toBe(before);
    expect(x("demo-run-label").textContent).toBe(d.run);

    await click(x("demo-run"));
    expect(x("demo-run-label").textContent).toBe(d.stop);
    expect(x("demo-run").getAttribute("aria-pressed")).toBe("true");
    await act(async () => void vi.advanceTimersByTime(4000));
    const typing = x("writing").textContent;
    expect(typing).not.toBe(before);

    await click(x("demo-run"));
    expect(x("demo-run-label").textContent).toBe(d.run);
    expect(x("demo-run").getAttribute("aria-pressed")).toBe("false");
    await act(async () => void vi.advanceTimersByTime(8000));
    expect(x("writing").textContent).toBe(typing);
  });

  it("asks before the reset overwrites typed text and keeps it on 'Zadrži izmjene'", async () => {
    await type(SENTENCE);
    expect(x("demo-confirm").hidden).toBe(true);
    await click(x("demo-reset"));
    expect(x("demo-confirm").hidden).toBe(false);
    expect(x("demo-keep").textContent).toBe(d.keep);
    expect(x("demo-confirm-text").textContent).toBe(d.confirmReset);
    await click(x("demo-keep"));
    expect(x("demo-confirm").hidden).toBe(true);
    expect(x("writing").textContent).toContain(SENTENCE);
  });

  it("asks before the demonstration overwrites typed text; overwriting restores the starting text", async () => {
    await type(SENTENCE);
    await click(x("demo-run"));
    expect(x("demo-confirm").hidden).toBe(false);
    expect(x("demo-confirm-text").textContent).toBe(d.confirmRun);
    expect(x("demo-run-label").textContent).toBe(d.run);
    await click(x("demo-overwrite"));
    expect(x("writing").textContent).not.toContain(SENTENCE);
    expect(x("demo-run-label").textContent).toBe(d.stop);
  });

  it("does not ask when the visitor typed nothing", async () => {
    await click(x("demo-reset"));
    expect(x("demo-confirm").hidden).toBe(true);
  });

  it("shows the same sentence in both views, also after declining the reset", async () => {
    await type(SENTENCE);
    await toggleTo("teacher");
    expect(x("reading").textContent).toContain(SENTENCE);
    await toggleTo("student");
    await click(x("demo-reset"));
    await click(x("demo-keep"));
    expect(x("writing").textContent).toContain(SENTENCE);
    await toggleTo("teacher");
    expect(x("reading").textContent).toContain(SENTENCE);
  });

  it("sends and stores nothing", async () => {
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    const beacon = vi.fn();
    Object.defineProperty(navigator, "sendBeacon", { value: beacon, configurable: true });
    await type(SENTENCE);
    await click(x("demo-run"));
    await click(x("demo-overwrite"));
    await act(async () => void vi.advanceTimersByTime(30000));
    await toggleTo("teacher");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
    expect(document.cookie).toBe("");
  });
});
