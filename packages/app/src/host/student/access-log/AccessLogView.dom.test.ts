// @vitest-environment jsdom
// STE-RP-2: the filter "Samo nastavnik" and the explanation of each entry. Invented names only.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";

import { studentHostHr } from "../i18n/messages.hr";
import { AccessLogDays } from "./AccessLogView";
import { accessLogDaysOf, type AccessLogEntry } from "./days";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const a = studentHostHr.accessLog;
const entry = (n: number, role: AccessLogEntry["role"], surname: string): AccessLogEntry => ({
  id: `00000000-0000-4000-8000-00000000000${n}`, at: `2026-11-0${n}T10:00:00.000Z`, role, surface: "replay",
  reader: { givenName: "Ogledni", familyName: surname },
});

describe("access log filter and explanations", () => {
  it("narrows the page to teachers, back to all, and says when a page has none", async () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    const show = (entries: AccessLogEntry[], key: string) =>
      act(async () => { root.render(h(AccessLogDays, { key, days: accessLogDaysOf(entries), olderHref: null })); });
    const press = (label: string) => act(async () => { [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.click(); });

    await show([entry(1, "teacher", "Prvi"), entry(2, "mentor", "Drugi"), entry(3, "seminar_teacher", "Treci")], "a");
    expect(host.querySelectorAll("li small")).toHaveLength(3);
    expect(host.querySelectorAll('li small[data-appearance-field="access-explanation"][data-appearance-label]')).toHaveLength(3);
    expect(host.querySelector("li small")?.textContent).toBe(a.explanations.replay);
    await press(a.filterTeacher);
    expect(host.textContent).toContain("Prvi");
    expect(host.textContent).toContain("Treci");
    expect(host.textContent).not.toContain("Drugi");
    await press(a.filterAll);
    expect(host.textContent).toContain("Drugi");

    await show([entry(2, "mentor", "Drugi")], "b");
    await press(a.filterTeacher);
    expect(host.textContent).toContain(a.noTeacher);
    act(() => root.unmount());
  });
});
