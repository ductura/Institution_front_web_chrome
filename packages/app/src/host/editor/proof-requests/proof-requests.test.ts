import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { proofRequestsHr as t, recommendedSourcesHr as r12 } from "./messages.hr";
import { SourceExtrasContext, type SourceExtras } from "@/components/editor/sources/panel/source-extras";
import { ProofRequestsView, RecommendedSourcesView } from "./ProofRequests";
import { readRecommended } from "./recommended-sources";
import { dayOf, openRows, readRequests, type ProofRequest } from "./proof-requests";

const A = "0f0e0d0c-0b0a-4908-8706-050403020115";
const S1 = "11111111-2222-4333-8444-555566667777";
const S2 = "22222222-3333-4444-8555-666677778888";
const NOW = Date.parse("2026-11-25T12:00:00.000Z");

const req = (id: string, sourceId: string, dueAt: string, closedAt: string | null = null): ProofRequest =>
  ({ id, sourceId, instruction: ` Izmišljena uputa ${id} `, dueAt, closedAt });

describe("ED-15 zatražene potvrde: reading", () => {
  it("reads student.source-proof-requests.get through the client and keeps only what the student may see", async () => {
    const calls: unknown[] = [];
    const call = (async (id: string, input: unknown) => {
      calls.push([id, input]);
      return { ok: true, status: 200, body: { proofRequests: [{ ...req("r1", S1, "2026-11-28T10:00:00.000Z"), createdAt: "2026-11-20T10:00:00.000Z", extra: "x" }] } };
    }) as never;
    expect(await readRequests(call, A)).toEqual({ kind: "ready", requests: [req("r1", S1, "2026-11-28T10:00:00.000Z")] });
    expect(calls).toEqual([["student.source-proof-requests.get", { params: { assignmentId: A }, query: undefined, body: undefined }]]);
  });

  it("an error, a thrown call or a reply off the contract is unavailable", async () => {
    expect(await readRequests((async () => ({ ok: false, status: 503 })) as never, A)).toEqual({ kind: "unavailable" });
    expect(await readRequests((async () => { throw new Error("mreža"); }) as never, A)).toEqual({ kind: "unavailable" });
    expect(await readRequests((async () => ({ ok: true, status: 200, body: { proofRequests: [{ id: 1 }] } })) as never, A)).toEqual({ kind: "unavailable" });
    expect(await readRequests((async () => ({ ok: true, status: 200, body: {} })) as never, A)).toEqual({ kind: "unavailable" });
  });
});

describe("ED-15 zatražene potvrde: rows", () => {
  it("lists open requests only, earliest deadline first, named by the work's source", () => {
    const rows = openRows([
      req("r1", S1, "2026-12-01T10:00:00.000Z"),
      req("r2", S2, "2026-11-28T10:00:00.000Z", "2026-11-21T10:00:00.000Z"),
      req("r3", S2, "2026-11-20T10:00:00.000Z"),
    ], [{ id: S1, label: "Izmišljena (2021)" }], NOW);
    expect(rows.map((r) => [r.id, r.label, r.instruction, r.overdue])).toEqual([
      ["r3", null, "Izmišljena uputa r3", true],
      ["r1", "Izmišljena (2021)", "Izmišljena uputa r1", false],
    ]);
  });

  it("writes the day the Croatian way and nothing for a broken date", () => {
    expect(dayOf("2026-11-28T10:00:00.000Z")).toBe("28. 11. 2026.");
    expect(dayOf("nije datum")).toBe("");
  });

  it("counts the waiting citations in Croatian, as the prototype's card", () => {
    expect([1, 2, 5, 11, 21, 22].map((n) => t.open(n, 0))).toEqual([
      "1 navod čeka potvrdu.", "2 navoda čekaju potvrdu.", "5 navoda čeka potvrdu.",
      "11 navoda čeka potvrdu.", "21 navod čeka potvrdu.", "22 navoda čekaju potvrdu.",
    ]);
    expect(t.open(1, 2)).toBe("1 navod čeka potvrdu · priloženo 2.");
  });

  it("keeps the requested source for the row's buttons", () => {
    expect(openRows([req("r1", S1, "2026-12-01T10:00:00.000Z")], [], NOW)[0]?.sourceId).toBe(S1);
  });
});

describe("ED-15 zatražene potvrde: the card (ED-CIJELI, prototype sources2.js srcTop)", () => {
  const out = (read: Parameters<typeof ProofRequestsView>[0]["read"], extras: SourceExtras = {}) =>
    renderToStaticMarkup(createElement(SourceExtrasContext.Provider, { value: extras },
      createElement(ProofRequestsView, { read, sources: [{ id: S1, label: "Izmišljena (2021)" }], now: NOW, onRetry: () => undefined })));

  it("shows nothing while loading, with no request and when every request is attached; an error says so with a retry", () => {
    expect(out({ kind: "loading" })).toBe("");
    expect(out({ kind: "ready", requests: [] })).toBe("");
    expect(out({ kind: "ready", requests: [req("r1", S1, "2026-12-01T10:00:00.000Z", "2026-11-21T10:00:00.000Z")] })).toBe("");
    const error = out({ kind: "unavailable" });
    expect(error).toContain("role=\"alert\"");
    expect(error).toContain(t.error);
    expect(error).toContain(t.retry);
  });

  it("says what waits, what to attach and by when, with Pokaži and Priloži where the panel offers them", () => {
    const read = { kind: "ready", requests: [req("r1", S1, "2026-12-01T10:00:00.000Z"), req("r2", S1, "2026-11-01T10:00:00.000Z", "2026-11-02T10:00:00.000Z")] } as const;
    const plain = out(read);
    expect(plain).toContain(t.title);
    expect(plain).toContain(t.open(1, 1));
    expect(plain).toContain("Izmišljena (2021)");
    expect(plain).toContain("Izmišljena uputa r1");
    expect(plain).toContain(t.due("1. 12. 2026."));
    expect(plain).not.toContain(t.show);
    expect(plain).not.toContain(t.attach);
    const both = out(read, { show: () => true, attach: () => undefined });
    expect(both).toContain(`${t.show}: Izmišljena (2021)`);
    expect(both).toContain(`${t.attach}: Izmišljena (2021)`);
  });
});
describe("EDI-R12 preporučeni izvori", () => {
  const rec = (id: string, requirement: "recommended" | "required" | null, title = "Izmišljena knjiga") =>
    ({ id, record: { id, authors: [{ kind: "person", family: "Izmišljenić", given: "Ivo" }], year: 2021, title }, requirement, createdAt: "x", updatedAt: "x" });

  it("reads student.work-sources.get and lists only the mentor's sources, required first", async () => {
    const calls: unknown[] = [];
    const call = (async (id: string, input: unknown) => {
      calls.push([id, input]);
      return { ok: true, status: 200, body: { sources: [rec("a", null), rec("b", "recommended"), rec("c", "required", "Druga")] } };
    }) as never;
    const read = await readRecommended(call, A);
    expect(read).toEqual({ kind: "ready", sources: [
      { id: "c", requirement: "required", label: "Izmišljenić (2021)", title: "Druga" },
      { id: "b", requirement: "recommended", label: "Izmišljenić (2021)", title: "Izmišljena knjiga" },
    ] });
    expect(calls).toEqual([["student.work-sources.get", { params: { assignmentId: A }, query: undefined, body: undefined }]]);
  });

  it("a work without recommendations is an empty, honest list, not an error", async () => {
    const call = (async () => ({ ok: true, status: 200, body: { sources: [rec("a", null)] } })) as never;
    expect(await readRecommended(call, A)).toEqual({ kind: "ready", sources: [] });
  });

  it("404 (someone else's work), 401, 5xx, a thrown call and a reply off the contract are never shown as an empty list", async () => {
    expect(await readRecommended((async () => ({ ok: false, status: 404 })) as never, A)).toEqual({ kind: "unavailable" });
    expect(await readRecommended((async () => ({ ok: false, status: 401 })) as never, A)).toEqual({ kind: "signedOut" });
    expect(await readRecommended((async () => ({ ok: false, status: 503 })) as never, A)).toEqual({ kind: "unavailable" });
    expect(await readRecommended((async () => { throw new Error("mreža"); }) as never, A)).toEqual({ kind: "unavailable" });
    expect(await readRecommended((async () => ({ ok: true, status: 200, body: {} })) as never, A)).toEqual({ kind: "unavailable" });
    expect(await readRecommended((async () => ({ ok: true, status: 200, body: { sources: [{ id: "x", record: {}, requirement: "zlo" }] } })) as never, A)).toEqual({ kind: "unavailable" });
  });

  it("renders the list, the empty state and the failure with a retry", () => {
    const ready = renderToStaticMarkup(createElement(RecommendedSourcesView, { onRetry: () => undefined, read: { kind: "ready", sources: [{ id: "b", requirement: "required", label: "Izmišljenić (2021)", title: "Knjiga" }] } }));
    expect(ready).toContain("Izmišljenić (2021)");
    expect(ready).toContain(r12.required);
    expect(renderToStaticMarkup(createElement(RecommendedSourcesView, { onRetry: () => undefined, read: { kind: "ready", sources: [] } }))).toContain(r12.none);
    const failed = renderToStaticMarkup(createElement(RecommendedSourcesView, { onRetry: () => undefined, read: { kind: "unavailable" } }));
    expect(failed).toContain(r12.error);
    expect(failed).toContain(r12.retry);
    expect(failed).not.toContain(r12.none);
  });
});
