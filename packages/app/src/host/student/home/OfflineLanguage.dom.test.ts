// @vitest-environment jsdom
// IDN-16: the desk without a network in English. A file of its own, so the English words are not loaded yet.
// Invented works only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import { storeLocale } from "../../../i18n/interface-locale";
import { LocaleProvider } from "../../../i18n/LocaleProvider";
import { OfflineDesk } from "./OfflineDesk";
import type { OfflineWork, StartDeps } from "./offline-desk";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const deps = (): StartDeps => ({ store: null, jar: null, online: () => false });
const work: OfflineWork = { assignmentId: "zadatak-1", title: "Sample seminar", course: "Sample course", dueAt: "2099-12-15T22:59:00.000Z" };

describe("the desk without a network in English", () => {
  it("names the works, the deadline and the note in English", async () => {
    Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
    storeLocale(window.localStorage, "en");
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const call = vi.fn(async () => ({ ok: true, status: 200, body: { locale: "en" } }));
    act(() => root.render(createElement(LocaleProvider, { call: call as never,
      children: createElement(OfflineDesk, { person: "d".repeat(64), base: "/aplikacija", onRetry: () => {}, deps, read: async () => [work] }) })));
    for (let i = 0; i < 5; i += 1) await act(async () => { await new Promise((done) => setTimeout(done, 0)); });
    await act(async () => { await vi.dynamicImportSettled(); });

    const text = host.textContent ?? "";
    expect(text).toContain("My assignments");
    expect(text).toContain("Due 15 December 2099");
    expect(text).toContain("Continue writing");
    expect(text).not.toMatch(/Bez mreže|Nastavi pisati|Rok /);
    act(() => root.unmount());
    host.remove();
  });
});
