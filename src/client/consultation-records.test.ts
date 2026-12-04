import { describe, expect, it, vi } from "vitest";

import { answerConsultationRecord, parseConfirmation, readConsultationList } from "./consultation-records";

const baseUrl = "http://localhost:4000";
const DOC = "izmisljeni-rad-0001";
const REC = "11111111-1111-4111-8111-111111111111";
const record = (confirmation?: unknown) => ({ id: REC, heldOn: "2026-12-01", revision: 3, topic: "Tema", agreement: "Dogovor", additions: [], ...(confirmation === undefined ? {} : { confirmation }) });

describe("consultation confirmation client", () => {
  it("parses a complete answer and treats anything else as unanswered", () => {
    expect(parseConfirmation({ state: "objected", objection: "Netočno", answeredAt: "2026-12-02T10:00:00.000Z" })).toEqual({ state: "objected", objection: "Netočno", answeredAt: "2026-12-02T10:00:00.000Z" });
    expect(parseConfirmation({ state: "confirmed", objection: null, answeredAt: "2026-12-02T10:00:00.000Z" })?.objection).toBeNull();
    expect(parseConfirmation(null)).toBeNull();
    expect(parseConfirmation({ state: "maybe", answeredAt: "x" })).toBeNull();
    expect(parseConfirmation({ state: "confirmed" })).toBeNull();
  });

  it("reads the confirmation of each record, null when absent", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ records: [
      record({ state: "confirmed", objection: null, answeredAt: "2026-12-02T10:00:00.000Z" }), record(null), record(),
    ] }));
    const read = await readConsultationList(DOC, { baseUrl, fetchImpl });
    expect(read.kind).toBe("ready");
    if (read.kind !== "ready") return;
    expect(read.records.map((r) => r.confirmation?.state ?? null)).toEqual(["confirmed", null, null]);
  });

  it("posts the answer to the confirmation route and returns it", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ state: "objected", objection: "Netočno", answeredAt: "2026-12-02T10:00:00.000Z" }, { status: 201 }));
    const result = await answerConsultationRecord(DOC, REC, { state: "objected", objection: "Netočno" }, { baseUrl, fetchImpl });
    expect(result).toEqual({ kind: "answered", answer: { state: "objected", objection: "Netočno", answeredAt: "2026-12-02T10:00:00.000Z" } });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(String(url)).toBe(`${baseUrl}/api/v1/works/${DOC}/consultation-records/${REC}/confirmation`);
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual({ state: "objected", objection: "Netočno" });
  });

  it.each([[409, "already-answered"], [404, "hidden"], [403, "hidden"], [401, "unauthorized"], [500, "unavailable"]] as const)("maps status %i to %s", async (status, kind) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ error: "x" }, { status }));
    expect(await answerConsultationRecord(DOC, REC, { state: "confirmed" }, { baseUrl, fetchImpl })).toEqual({ kind });
  });

  it("reports unavailable when the network fails", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"));
    expect(await answerConsultationRecord(DOC, REC, { state: "confirmed" }, { baseUrl, fetchImpl })).toEqual({ kind: "unavailable" });
  });
});
