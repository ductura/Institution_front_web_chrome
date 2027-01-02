// @vitest-environment jsdom
// IDN-16 step 3: the list, the chosen task and its sheet in English. A file of its own, so the English words are not loaded yet.
// Invented tasks only.
import { act, createElement as h } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../../../../src/client/student-notice.ts", () => ({
  readStudentNotice: async () => ({ kind: "available", view: { instructions: "Sample instructions.", wordMin: 1500, wordMax: 2000, aiPolicy: "partially_allowed" }, readAt: null }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock("../../shell/pins/PinButton", () => ({ PinButton: () => null }));
vi.mock("../courses/extension-request/RequestPanel", () => ({ default: () => null }));
vi.mock("./Guide", () => ({ Guide: () => null }));
vi.mock("./PersonalPlan", () => ({ PersonalPlan: () => null, usePrivateDates: () => new Map() }));

import { storeLocale } from "../../../i18n/interface-locale";
import { LocaleProvider } from "../../../i18n/LocaleProvider";
import { Desk } from "./TaskDesk";
import { installFakePlanServer, settlePlans } from "./plan-fake.test-support";
import { setPlanClient } from "./plan-store";
import { BASE, button, clean, mountNode, NO_SKICE, NOW, panelOf, press, task } from "./task-desk.test-support";
import { homeWordsEn } from "./words.en";

afterEach(() => { clean(); setPlanClient(null); });

describe("the desk in English", () => {
  it("names the list, the deadline, the action, the facts and the steps in English", async () => {
    installFakePlanServer();
    storeLocale(window.localStorage, "en");
    const call = vi.fn(async () => ({ ok: true, status: 200, body: { locale: "en" } }));
    const { host } = await mountNode(h(LocaleProvider, { call: call as never,
      children: h(Desk, { rows: [task(1, "zadatak", 3, "Sample seminar")], now: NOW, base: BASE, skice: NO_SKICE }) }));
    for (let i = 0; i < 5; i += 1) await act(async () => { await settlePlans(); });
    await act(async () => { await vi.dynamicImportSettled(); });
    await act(async () => { await settlePlans(); });

    const text = panelOf(host)!.textContent ?? "";
    for (const english of ["3 days left", "Thursday, 5 Mar, 10:00", "Start the work", "The work has not been started yet",
      "1,500 to 2,000 words", "partly allowed", "Instructions", "No steps yet."]) expect(text).toContain(english);
    expect(text).not.toMatch(/Započni rad|Još |Upute|Koraci|riječi/);

    const all = host.textContent ?? "";
    for (const english of ["My assignments", "To submit", "Submitted", "Drafts"]) expect(all).toContain(english);
    expect(all).not.toMatch(/Moji zadaci|Za predati|Predano|Ovaj tjedan|Rok |Novo/);
    expect(host.querySelector('[aria-label="Moving between assignments"], [aria-label="Chosen assignment"]')).not.toBeNull();
  });

  it("keeps the deadline group headings in English when grouping by deadline is chosen", async () => {
    installFakePlanServer();
    storeLocale(window.localStorage, "en");
    const call = vi.fn(async () => ({ ok: true, status: 200, body: { locale: "en" } }));
    const { host } = await mountNode(h(LocaleProvider, { call: call as never,
      children: h(Desk, { rows: [task(1, "zadatak", 3, "Sample seminar")], now: NOW, base: BASE, skice: NO_SKICE }) }));
    await act(async () => { await settlePlans(); });
    await press(button(host, "Način poretka, Poredaj"));
    await press([...host.querySelectorAll("aside button")].find((b) => b.textContent === "Rok")!);
    const headings = [...host.querySelectorAll("h3 button")].map((b) => `${b.getAttribute("aria-label") ?? ""} ${b.textContent}`).join(" ");
    expect(headings).toContain("This week");
    expect(headings).not.toContain("Ovaj tjedan");
  });

  it("says when something happened by the Zagreb calendar, also after a night the clocks change", () => {
    const { past, coverMonth } = homeWordsEn.panel;
    // 29 March 2099 is 23 hours long in Zagreb.
    const now = Date.parse("2099-03-29T22:30:00.000Z");
    expect(past("2099-03-29T07:05:00.000Z", now)).toBe("yesterday at 09:05");
    expect(past("2099-03-29T22:05:00.000Z", now)).toBe("today at 00:05");
    expect(coverMonth(3, "2099")).toBe("March 2099");
  });
});
