// @vitest-environment jsdom
// PIL-KORISTENJE-WEB: the page as it runs in the browser, over an in-memory server. Invented numbers only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PAGES, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { demoMetrics, fakeUsageServer } from "./fake-port";
import { usageMessages as t } from "./messages.hr";
import UsageMetricsPage from "./UsageMetricsPage";
import type { UsageCall } from "./contract";

// The date formatters read the person's region from the personal settings; no answer from the server here, so the
// defaults hold and the stubbed fetch below only sees the calls of the page itself.
vi.mock("../../settings/personal/store", async (importOriginal) => {
  const original = await importOriginal<typeof import("../../settings/personal/store")>();
  const store = original.createPersonalStore({ read: async () => ({ kind: "unavailable" }), save: async () => ({ kind: "failed" }) }, null, null);
  return { ...original, personalStore: () => store };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const page = PAGES.find((p) => p.path === "/ustanova/koristenje-sustava") as Page;
let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });

async function show(role: "admin" | "teacher" | "student" | null, call: UsageCall) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(createElement(HostContext.Provider, { value: { base: "/aplikacija", page, role, institution: null } },
      createElement(UsageMetricsPage, { call: () => call })));
  });
  await settle();
}
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });
const text = () => host!.textContent ?? "";

describe("PIL-KORISTENJE-WEB page", () => {
  it("shows anyone but the administrator a calm refusal and reads nothing", async () => {
    for (const role of ["teacher", "student", null] as const) {
      const srv = fakeUsageServer();
      await show(role, srv.call);
      expect(text()).toContain(t.denied);
      expect(srv.calls).toEqual([]);
      expect(host!.querySelectorAll("button, input, select")).toHaveLength(0);
      act(() => root?.unmount()); host?.remove();
    }
  });

  it("says source, as-of, rounding, the minimum group and the current role, and shows a table with each chart", async () => {
    const srv = fakeUsageServer();
    await show("admin", srv.call);
    expect(srv.calls).toEqual(["institution.usage-metrics.get"]);
    expect([...host!.querySelectorAll("[data-appearance-field]")].map(el=>el.textContent)).toEqual([t.chartNote,t.flowsLead]);
    for (const part of [t.source, t.rounding, t.threshold(5), t.roleValue, t.studentFlow, t.teacherFlow, t.teacherFlowNote]) expect(text()).toContain(part);
    expect(text()).toContain("12.12.2026.");
    // One table per role chart, one per flow chart, the per-day table and the two flow tables.
    expect(host!.querySelectorAll("table").length).toBeGreaterThanOrEqual(6 + 2 + 2);
  });

  it("a hidden count is said hidden, never 0, and no percent is shown", async () => {
    await show("admin", fakeUsageServer().call);
    expect(text()).toContain(t.hidden);
    expect(text()).not.toMatch(/\d\s?%/);
    const flowRow = [...host!.querySelectorAll("tr")].find((row) => row.textContent?.startsWith(t.studentSteps.submitted) && row.textContent.includes(t.hidden));
    expect(flowRow).toBeDefined();
  });

  it("does not turn the teacher flow into a judgment, and has no names, filter, export or ranking", async () => {
    await show("admin", fakeUsageServer().call);
    expect(text()).not.toMatch(/rangir|rang-lista|izvoz|preuzmi|filtr|trošak|troškov/i);
    expect(host!.querySelectorAll("input, select, a[download]")).toHaveLength(0);
  });

  it("all hidden says so; nothing counted shows the empty state", async () => {
    await show("admin", fakeUsageServer({ metrics: demoMetrics({ hideAll: true }) }).call);
    expect(text()).toContain(t.allHidden(5));
    act(() => root?.unmount()); host?.remove();
    await show("admin", fakeUsageServer({ metrics: demoMetrics({ zero: true }) }).call);
    expect(text()).toContain(t.empty);
  });

  it("401, 403 and 503 show their own text; only 401 and 503 offer a new read, and it reads again", async () => {
    for (const [status, message] of [[401, t.readErrors.signedOut], [403, t.readErrors.denied], [503, t.readErrors.unavailable]] as const) {
      const srv = fakeUsageServer({ status });
      await show("admin", srv.call);
      expect(text()).toContain(message);
      const retry = [...host!.querySelectorAll("button")].find((b) => b.textContent === t.retry);
      if (status === 403) expect(retry).toBeUndefined();
      else {
        await act(async () => { retry!.click(); });
        await settle();
        expect(srv.calls).toHaveLength(2);
      }
      act(() => root?.unmount()); host?.remove();
    }
  });
});
