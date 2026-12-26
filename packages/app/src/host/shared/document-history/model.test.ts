import { describe, expect, it } from "vitest";

import { FAKE_IMPORTS, fakeDocumentHistoryPort } from "./fake-port";
import { claimLines, historyView, loadHistory } from "./model";
import { documentHistoryMessages as text } from "./messages.hr";

describe("document history (WEB-1802)", () => {
  it("lists imports newest first and answers the same for any reader (the port takes no role)", async () => {
    const port = fakeDocumentHistoryPort();
    const a = await loadHistory(port, "w1");
    const b = await loadHistory(port, "w1");
    expect(a).toEqual(b);
    if (a.kind !== "ready") throw new Error("expected ready");
    expect(a.rows.map((r) => r.id)).toEqual(["imp-2", "imp-1"]);
  });

  it("names an import by its file and lists what else the file says, which one note calls unchecked", async () => {
    const view = await loadHistory(fakeDocumentHistoryPort(), "w1");
    if (view.kind !== "ready") throw new Error("expected ready");
    const row = view.rows.find((r) => r.id === "imp-1")!;
    expect(row.claims.map((c) => c.key)).toEqual(["creator", "createdAt", "modifiedAt", "revisions"]);
    expect(row).toMatchObject({ name: "primjer-seminar.docx", small: "Word, 10. 11. 2026. 10:30" });
    expect(row.claims.find((c) => c.key === "createdAt")?.value).toBe("01. 11. 2026. 09:00");
    expect(text.note).toBe("Podaci su iz same datoteke i nisu provjereni.");
  });

  it("writes the import time on the Zagreb clock like the versions, never in UTC (ED-PANEL-POVIJEST)", () => {
    const view = historyView({ kind: "ready", imports: [{ ...FAKE_IMPORTS[0]!, importedAt: "2026-11-10T09:30:00Z" }] });
    if (view.kind !== "ready") throw new Error("expected ready");
    expect(view.rows[0]!.small).toBe("Word, 10. 11. 2026. 10:30");
  });

  it("skips absent or invalid claims and keeps the import itself", () => {
    expect(claimLines({ creator: "", revisions: -1 })).toEqual([]);
    const view = historyView({ kind: "ready", imports: [{ ...FAKE_IMPORTS[1]!, claims: {} }] });
    expect(view).toMatchObject({ kind: "ready", rows: [{ id: "imp-2", name: "PDF", claims: [] }] });
  });

  it("has an empty state and never invents data on failure", async () => {
    expect(historyView({ kind: "ready", imports: [] })).toEqual({ kind: "empty" });
    expect(historyView({ kind: "signedOut" })).toEqual({ kind: "signedOut" });
    const failing = { read: async () => { throw new Error("x"); } };
    expect(await loadHistory(failing, "w1")).toEqual({ kind: "unavailable" });
  });
});
