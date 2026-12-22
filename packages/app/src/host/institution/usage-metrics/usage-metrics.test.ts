import { describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../src/client/api";
import { PAGES } from "../../../routes";
import { resolve } from "../../../routes";
import { allHidden, nothingCounted, readUsageMetrics, seriesOf } from "./contract";
import { demoMetrics, fakeUsageServer } from "./fake-port";

// PIL-KORISTENJE-WEB: the contract side of the page. Invented numbers only.
describe("readUsageMetrics", () => {
  it("reads once and keeps hidden counts null, never 0", async () => {
    const srv = fakeUsageServer();
    const out = await readUsageMetrics(srv.call);
    expect(srv.calls).toEqual(["institution.usage-metrics.get"]);
    expect(out.kind).toBe("ready");
    if (out.kind !== "ready") return;
    expect(seriesOf(out.metrics, "mentor").every((count) => count === null)).toBe(true);
    expect(seriesOf(out.metrics, "student")[0]).toBe(40);
  });

  it("maps 401, 403 and 503 to their own refusal, and a dropped connection to unavailable", async () => {
    expect(await readUsageMetrics(fakeUsageServer({ status: 401 }).call)).toEqual({ kind: "signedOut" });
    expect(await readUsageMetrics(fakeUsageServer({ status: 403 }).call)).toEqual({ kind: "denied" });
    expect(await readUsageMetrics(fakeUsageServer({ status: 503 }).call)).toEqual({ kind: "unavailable" });
    expect(await readUsageMetrics(fakeUsageServer({ throws: true }).call)).toEqual({ kind: "unavailable" });
  });

  it("an answer outside the contract is unusable as a whole", async () => {
    const good = demoMetrics();
    const bad: unknown[] = [
      { ...good, minimumGroup: 3 },
      { ...good, active: good.active.slice(1) },
      { ...good, extra: 1 },
      { ...good, active: good.active.map((d, i) => (i === 0 ? { ...d, byRole: d.byRole.map((e) => ({ ...e, users: 7 })) } : d)) },
      { ...good, active: good.active.map((d, i) => (i === 0 ? { ...d, byRole: d.byRole.map((e) => ({ ...e, users: 2 })) } : d)) },
      { ...good, active: good.active.map((d) => ({ ...d, day: good.active[0]!.day })) },
      { ...good, flows: { ...good.flows, student: good.flows.student.map((r) => ({ ...r, step: "signed_in" })) } },
      { ...good, active: good.active.map((d, i) => (i === 0 ? { ...d, byRole: d.byRole.map((e, j) => ({ ...e, role: j === 0 ? "student" : e.role })) } : d)) },
      "text",
      null,
    ];
    for (const metrics of bad) expect(await readUsageMetrics(fakeUsageServer({ metrics }).call), JSON.stringify(metrics)?.slice(0, 60)).toEqual({ kind: "unavailable" });
  });

  it("uses a queryless GET through the shared client and refuses a malformed privacy threshold", async () => {
    const metrics = demoMetrics();
    const fetchImpl = vi.fn<typeof fetch>()
      .mockImplementationOnce(async () => Response.json(metrics))
      .mockImplementationOnce(async () => Response.json({ ...metrics, minimumGroup: 4 }));
    const call = createApi({ baseUrl: "https://example.test", fetchImpl });

    const good = await readUsageMetrics(call);
    expect(good.kind).toBe("ready");
    if (good.kind !== "ready") throw new Error("Expected valid usage metrics");
    expect(seriesOf(good.metrics, "mentor")).toEqual(Array(28).fill(null));

    expect(await readUsageMetrics(call)).toEqual({ kind: "unavailable" });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    for (const [url, init] of fetchImpl.mock.calls) {
      expect(String(url)).toBe("https://example.test/api/v1/institution/usage-metrics");
      expect(init?.method).toBe("GET");
      expect(init?.body).toBeUndefined();
    }
  });

  it("tells all-hidden from nothing counted", () => {
    expect(allHidden(demoMetrics({ hideAll: true }))).toBe(true);
    expect(nothingCounted(demoMetrics({ hideAll: true }))).toBe(false);
    expect(nothingCounted(demoMetrics({ zero: true }))).toBe(true);
    expect(allHidden(demoMetrics())).toBe(false);
    // Zeros beside a hidden count may hide people: not "nothing counted".
    const zero = demoMetrics({ zero: true });
    const mixed = { ...zero, active: zero.active.map((day, i) => (i === 0 ? { ...day, byRole: day.byRole.map((e, j) => (j === 0 ? { ...e, users: null } : e)) } : day)) };
    expect(nothingCounted(mixed)).toBe(false);
  });
});

describe("the route", () => {
  const page = PAGES.find((p) => p.path === "/ustanova/koristenje-sustava");
  it("is the administrator's page only", () => {
    expect(page?.roles).toEqual(["admin"]);
    expect(resolve("/ustanova/koristenje-sustava", "admin")).toEqual({ kind: "page", page });
    expect(resolve("/ustanova/koristenje-sustava", "teacher").kind).toBe("redirect");
    expect(resolve("/ustanova/koristenje-sustava", "student").kind).toBe("redirect");
    expect(resolve("/ustanova/koristenje-sustava", null).kind).toBe("redirect");
  });
});
