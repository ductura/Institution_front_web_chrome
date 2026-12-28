import { describe, expect, it, vi } from "vitest";

import { forbiddenInReview, NEVER } from "../../../shared/work-review/forbidden";
import { rhythmMessages as t } from "./messages.hr";
import * as model from "./model";
import { PAGE_SIZE, gapsText, rowsOf, visibleRows, type RhythmBurst } from "./model";
import { rhythmReader } from "./read";

const DOC = "demo-rad-1";
const burst = (n: number, gapsMs: readonly number[] = [210, 180, 340]): RhythmBurst => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`, gapsMs, recordedAt: "2026-10-20T16:10:00.000Z",
});

describe("rhythm rows (C13: only what the record holds)", () => {
  it("keeps every gap as recorded, its count and the server's order", () => {
    const rows = rowsOf([burst(2, [5, 0, 3600000]), burst(1, [42])]);
    expect(rows.map((row) => row.id)).toEqual([burst(2).id, burst(1).id]);
    expect(rows[0]).toMatchObject({ count: 3, gaps: [5, 0, 3600000] });
    expect(rows[0]?.at).toBe("20. listopada 2026. u 18:10");
    expect(gapsText(rows[0]!.gaps)).toBe("5, 0, 3600000 ms");
  });

  it("pages rows without dropping or inventing any", () => {
    const rows = rowsOf(Array.from({ length: PAGE_SIZE + 3 }, (_, i) => burst(i)));
    expect(visibleRows(rows, 1)).toHaveLength(PAGE_SIZE);
    expect(visibleRows(rows, 2)).toHaveLength(PAGE_SIZE + 3);
    expect(visibleRows(rows, 0)).toHaveLength(PAGE_SIZE);
    expect(visibleRows([], 3)).toEqual([]);
  });

  it("exports no measure derived from the gaps (no sum, mean, median, speed or rating)", () => {
    expect(Object.keys(model).filter((name) => /sum|avg|average|mean|median|speed|rate|score|compare|suspic/i.test(name))).toEqual([]);
  });
});

describe("rhythm texts", () => {
  it("hold no forbidden term and no verdict; say it is no proof of authorship", () => {
    const texts = Object.values(t).map((value) => (typeof value === "function" ? (value as (a: number, b: number) => string)(3, 7) : value));
    for (const text of texts) {
      expect({ text, found: forbiddenInReview(text) }).toEqual({ text, found: [] });
      expect({ text, never: NEVER.test(text) }).toEqual({ text, never: false });
    }
    expect(t.notProof).toContain("nije dokaz autorstva");
    // Owner, 24. 12. 2026.: the rhythm stays with the work and goes with it, not 30 days after the submission.
    expect(t.kept).toContain("Ritam se čuva uz rad i briše zajedno s njim.");
    expect(texts.join(" ")).not.toContain("30 dana");
  });
});

describe("the words beside pauses and rhythm (R-124)", () => {
  it("compare the student with nobody and name nothing normal, suspicious or average", () => {
    expect(t.usual).not.toMatch(/normaln|sumnj|prosje|drugi|odstup|neobičn|studen/i);
    expect(t.usual).toMatch(/ništa se ne zaključuje|se ništa ne zaključuje/);
  });
});

describe("rhythm read port over work.input-rhythm.get", () => {
  let fetchImpl: typeof fetch = async () => { throw new TypeError("not set"); };
  const reader = () => rhythmReader({ baseUrl: "http://localhost", fetchImpl: (...args) => fetchImpl(...args) });
  const answer = (status: number, body: unknown) => {
    const fetcher = vi.fn(async (..._args: Parameters<typeof fetch>) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
    fetchImpl = fetcher;
    return fetcher;
  };

  it("tells a rhythm that is off from one with nothing recorded, by the setting of the work", async () => {
    const serve = (setting: Response) => { fetchImpl = async (input) => (String(input instanceof Request ? input.url : input).endsWith("/setting") ? setting : Response.json({ bursts: [] })); };
    serve(Response.json({ enabled: false, changedBy: null, changedAt: null }));
    expect(await reader()(DOC)).toEqual({ kind: "off" });
    serve(Response.json({ error: "unavailable" }, { status: 503 }));
    expect(await reader()(DOC)).toEqual({ kind: "unavailable" });
    serve(Response.json({ error: "unauthorized" }, { status: 401 }));
    expect(await reader()(DOC)).toEqual({ kind: "signedOut" });
  });

  it("reads the bursts of the work by its id", async () => {
    const fetcher = answer(200, { bursts: [burst(1)] });
    expect(await reader()(DOC)).toEqual({ kind: "ready", bursts: [burst(1)] });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(String((fetcher.mock.calls[0] as unknown[])[0])).toContain(`/api/v1/works/${DOC}/input-rhythm`);
  });

  it("an empty answer is ready with no bursts when recording is enabled", async () => {
    answer(200, { bursts: [] }).mockResolvedValueOnce(Response.json({ bursts: [] }))
      .mockResolvedValueOnce(Response.json({ enabled: true, changedBy: null, changedAt: null }));
    expect(await reader()(DOC)).toEqual({ kind: "ready", bursts: [] });
  });

  it("another's or an unknown work (404) is unavailable: existence is not told", async () => {
    answer(404, { error: "not_found" });
    expect(await reader()(DOC)).toEqual({ kind: "unavailable" });
  });

  it("401 is signedOut, 503 and a broken connection are unavailable", async () => {
    answer(401, { error: "unauthorized" });
    expect(await reader()(DOC)).toEqual({ kind: "signedOut" });
    answer(503, { error: "unavailable" });
    expect(await reader()(DOC)).toEqual({ kind: "unavailable" });
    fetchImpl = async () => { throw new TypeError("offline"); };
    expect(await reader()(DOC)).toEqual({ kind: "unavailable" });
  });

  it("an answer outside the contract (a derived field) is unavailable, never shown", async () => {
    answer(200, { bursts: [{ ...burst(1), speed: 3 }] });
    expect(await reader()(DOC)).toEqual({ kind: "unavailable" });
    answer(200, { bursts: [{ ...burst(1), gapsMs: [] }] });
    expect(await reader()(DOC)).toEqual({ kind: "unavailable" });
  });

  it("an empty id is not sent", async () => {
    const fetcher = answer(200, { bursts: [] });
    expect(await reader()("")).toEqual({ kind: "unavailable" });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
