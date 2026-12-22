import { describe, expect, it } from "vitest";

import vectors from "@/client/migration-contract-vectors.generated.json" with { type: "json" };
import { PERSONAL_NOTES } from "@/client/device-forget";
import type { AnalysisCatalogue } from "../../analysis/api/read";
import { buildRequest, type Dataset } from "../../analysis/choose/build-request";
import { ANALYSES_KEY_PREFIX, MAX_SAVED, readSaved, rerun, toSaved, withoutSaved, withSaved, writeSaved } from "./saved-analyses";

type Vector = { route: string; name: string; response: { body?: unknown } };
const catalogue = (vectors as Vector[]).find((entry) => entry.route === "analysis.catalogue.get" && entry.response.body !== undefined)?.response.body as AnalysisCatalogue;

// Invented data only.
const dataset: Dataset = {
  columns: [{ name: "Skupina", kind: "category" }, { name: "Visina", kind: "numeric" }, { name: "Masa", kind: "numeric" }],
  rows: [["A", 1.5, 2], ["B", 2, null], ["A", 3, 4.5]],
};
const built = buildRequest(dataset, { analysisId: "correlation", variables: ["Visina", "Masa"] }, catalogue);
if (!built.ok) throw new Error("the test request must build");
const request = built.request;
const now = new Date("2026-12-21T10:00:00Z");

const memory = (): Storage => {
  const map = new Map<string, string>();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k), key: (i) => [...map.keys()][i] ?? null, clear: () => map.clear(), get length() { return map.size; } };
};

describe("saved analyses (STE-STA-2)", () => {
  it("keeps only the setup: no row, no value, no result", () => {
    const saved = toSaved(request, now, "a1");
    expect(saved).toEqual({
      id: "a1", analysisId: "correlation", analysisVersion: request.analysisVersion, variables: ["Visina", "Masa"],
      columns: dataset.columns, savedAt: "2026-12-21T10:00:00.000Z",
    });
    expect(JSON.stringify(saved)).not.toContain("1.5");
    expect(Object.keys(saved)).not.toContain("rows");
  });

  it("is a personal note put aside at sign-out", () => {
    expect(PERSONAL_NOTES).toContain(ANALYSES_KEY_PREFIX);
  });

  it("writes and reads the list back, and reads a broken or foreign store as empty", () => {
    const store = memory();
    writeSaved([toSaved(request, now, "a1")], store);
    expect(readSaved(store).map((s) => s.id)).toEqual(["a1"]);
    store.setItem(`${ANALYSES_KEY_PREFIX}saved`, "{nije json");
    expect(readSaved(store)).toEqual([]);
    store.setItem(`${ANALYSES_KEY_PREFIX}saved`, JSON.stringify([{ id: "x" }, { ...toSaved(request, now, "a2"), rows: [[1]] }]));
    const read = readSaved(store);
    expect(read.map((s) => s.id)).toEqual(["a2"]);
    expect(Object.keys(read[0]!)).not.toContain("rows");
    expect(readSaved(null)).toEqual([]);
    const broken = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    expect(readSaved(broken)).toEqual([]);
    expect(() => writeSaved([], broken)).not.toThrow();
  });

  it("puts a new analysis first, replaces the same setup, keeps at most the newest and removes one", () => {
    const a = toSaved(request, now, "a");
    const b = toSaved({ ...request, analysisId: "descriptive", variables: ["Visina"] }, now, "b");
    const again = toSaved(request, now, "c");
    const list = withSaved(withSaved(withSaved([], a), b), again);
    expect(list.map((s) => s.id)).toEqual(["c", "b"]);
    expect(withoutSaved(list, "b").map((s) => s.id)).toEqual(["c"]);
    const many = Array.from({ length: MAX_SAVED + 5 }, (_, i) => toSaved({ ...request, variables: [`v${i}`] }, now, `m${i}`))
      .reduce(withSaved, [] as ReturnType<typeof withSaved>);
    expect(many).toHaveLength(MAX_SAVED);
    expect(many[0]!.id).toBe(`m${MAX_SAVED + 4}`);
  });

  it("runs again on the loaded set through the page's own check", () => {
    const again = rerun(toSaved(request, now, "a"), dataset, catalogue);
    expect(again).toEqual({ ok: true, request, versionChanged: false });
    const older = rerun({ ...toSaved(request, now, "a"), analysisVersion: "0.0.1" }, dataset, catalogue);
    expect(older.ok && older.versionChanged).toBe(true);
  });

  it("names a missing or changed column and never guesses", () => {
    const saved = toSaved(request, now, "a");
    const without: Dataset = { columns: dataset.columns.filter((c) => c.name !== "Masa"), rows: dataset.rows.map((r) => r.slice(0, 2)) };
    expect(rerun(saved, without, catalogue)).toEqual({ ok: false, reason: "missingColumns", names: ["Masa"] });
    const asText: Dataset = { columns: dataset.columns.map((c) => (c.name === "Visina" ? { ...c, kind: "category" } : c)), rows: dataset.rows };
    expect(rerun(saved, asText, catalogue)).toEqual({ ok: false, reason: "kindChanged", names: ["Visina"] });
    expect(rerun(saved, { ...dataset, rows: [] }, catalogue)).toEqual({ ok: false, reason: "noRows" });
  });
});

describe("saved analyses text", () => {
  it("says that only the setup is kept, and names what is missing", async () => {
    const { statisticalAnalysisText: t } = await import("./messages.hr");
    expect(t.saved.note).toContain("Podaci i rezultat se ne spremaju");
    expect(t.saved.missingColumns).toContain("{names}");
    expect(t.saved.kindChanged).toContain("{names}");
    expect([t.saved.heading, t.saved.save, t.saved.none, t.saved.rerun, t.saved.remove, t.saved.versionChanged].every((x) => x.length > 0)).toBe(true);
  });
});
