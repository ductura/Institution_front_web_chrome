// @vitest-environment jsdom
// IDN-16: "Moj tjedan" in English, days included.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { storeLocale } from "../../../i18n/interface-locale";
import { LocaleProvider } from "../../../i18n/LocaleProvider";
import { setPlanClient } from "./plan-store";
import { installFakePlanServer, settlePlans } from "./plan-fake.test-support";
import type { TaskRow } from "./model";
import { WeekDesk } from "./WeekPage";
import { useWeekWords, WeekWordsContext } from "./week-words";
import { weekWordsEn } from "./week-words.en";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | undefined;
beforeEach(() => { window.localStorage.clear(); installFakePlanServer(); });
afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; setPlanClient(null); });

const NOW = Date.parse("2026-12-16T10:00:00.000Z");
const rows = [{
  id: "8b9c0d1e-2f3a-4b4c-9d5e-6f7a8b9c0d81", title: "Trial essay", course: "Trial course", dueAt: "2026-12-17T22:59:00.000Z",
  kind: "zadatak", extended: false, practice: false,
} as unknown as TaskRow];

function InWords() {
  const words = useWeekWords();
  if (words === null) return null;
  return createElement(WeekWordsContext.Provider, { value: words }, createElement(WeekDesk, { rows, now: NOW, base: "/aplikacija" as never }));
}

describe("the week in English", () => {
  it("says the page, the days and the deadline in English", async () => {
    storeLocale(window.localStorage, "en");
    const call = vi.fn().mockResolvedValue({ ok: true, status: 200, body: { locale: "en" } });
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(createElement(LocaleProvider, { call: call as never, children: createElement(InWords) }));
      await vi.dynamicImportSettled();
      await settlePlans();
    });

    expect(host.textContent).toContain("My week");
    expect(host.textContent).toContain("Week 14 to 20 December 2026");
    expect(host.textContent).toContain("Thursday");
    expect(host.textContent).toContain("by 23:59");
    expect(host.textContent).toContain("My consultations");
    expect(host.textContent).not.toMatch(/Tjedan|Rok|Danas|riječ|Dodaj/u);
  });

  it("counts and names days the English way", () => {
    expect(weekWordsEn.weekTitle("2026-12-28")).toBe("28 December 2026 to 3 January 2027");
    expect(weekWordsEn.weekTitle("2026-11-30")).toBe("30 November to 6 December 2026");
    expect(weekWordsEn.range(1, 1200)).toBe("1 to 1,200 words");
    expect(weekWordsEn.inDays(1)).toBe("in 1 day");
    expect(weekWordsEn.shortDateTime("2026-12-17T22:59:00.000Z")).toBe("17 December at 23:59");
    expect(weekWordsEn.shortDate("")).toBe("");
  });
});
