// ARH-S9b: what the student sees after publications whose answers were lost. Invented ids and texts only.
import { describe, expect, it } from "vitest";

import { objavaPort, type ObjavaTransport } from "../../submissions/objava/port";
import { publicationOrder } from "./publication-order";
import type { Call } from "./port";
import { publishAssessment } from "./publication-port";

const at = "2026-12-22T10:00:00.000Z";
const said = (feedback: string) => ({ rubricVersion: 1, selectedLevels: [{ criterionId: "k1", level: 2 as const }], feedback });
const A = said("Prvi tekst."), B = said("Drugi tekst.");
const BULK = "skupna objava";
type Body = { requestKey: string; rubricVersion: number; feedback?: string | null; selectedLevels?: unknown; works?: { documentId: string }[] };

/** The server's rule: a key seen before writes nothing and answers with what it wrote then. `lose` drops the next answers. */
function server() {
  const sees = new Map<string, string>(), stored = new Map<string, unknown>(), keys: string[] = [];
  const state = { lose: 0, refuse: 0 };
  const call = (async (id: string, input: { params?: { documentId?: string }; body?: unknown }) => {
    if (id === "teacher.assignment-rubric.get") return { ok: true, status: 200, body: { version: 1, criteria: [] } };
    const { requestKey, ...body } = input.body as Body;
    keys.push(requestKey);
    if (state.refuse > 0) { const status = state.refuse; state.refuse = 0; return { ok: false, status, code: "x" }; }
    if (!stored.has(requestKey)) {
      const publication = { id: `p${keys.length}`, rubricVersion: 1, selectedLevels: body.selectedLevels ?? [], feedback: body.feedback ?? null, replaces: null, publishedAt: at };
      if (body.works) for (const { documentId } of body.works) sees.set(documentId, BULK);
      else sees.set(input.params!.documentId!, body.feedback!);
      stored.set(requestKey, body.works ? { publications: body.works.map(({ documentId }) => ({ documentId, created: true, publication })) } : publication);
    }
    if (state.lose > 0) { state.lose -= 1; throw new TypeError("connection lost"); }
    return { ok: true, status: 200, body: stored.get(requestKey) };
  }) as unknown as Call & ObjavaTransport;
  return { call, sees, state, keys };
}

describe("A with a lost answer, then B, then A again publishes A", () => {
  it.each([["B is confirmed", 1], ["B is lost too", 2]])("one work; %s", async (_, lose) => {
    const { call, sees, state } = server();
    const id = `one-${lose}`;
    state.lose = lose;
    expect((await publishAssessment(call, id, A, null)).kind).toBe("unconfirmed");
    expect((await publishAssessment(call, id, B, null)).kind).toBe(lose === 1 ? "published" : "unconfirmed");
    expect(sees.get(id)).toBe(B.feedback);
    expect((await publishAssessment(call, id, A, null)).kind).toBe("published");
    expect(sees.get(id)).toBe(A.feedback);
  });
  it.each([["B is confirmed", 1], ["B is lost too", 2]])("the bulk one, then one of its works alone, then the bulk one; %s", async (_, lose) => {
    const { call, sees, state } = server();
    const port = objavaPort(call), id = `bulk-${lose}`;
    state.lose = lose;
    expect((await port.publish("a1", [id, `${id}-other`], [null, null])).kind).toBe("nepoznato");
    await publishAssessment(call, id, B, null);
    expect(sees.get(id)).toBe(B.feedback);
    expect((await port.publish("a1", [id, `${id}-other`], [null, null])).kind).toBe("odgovor");
    expect(sees.get(id)).toBe(BULK);
  });
  it("one work, then the bulk one, then the one work", async () => {
    const { call, sees, state } = server();
    state.lose = 1;
    await publishAssessment(call, "mixed", A, null);
    expect((await objavaPort(call).publish("a1", ["mixed"], [null])).kind).toBe("odgovor");
    expect(sees.get("mixed")).toBe(BULK);
    expect((await publishAssessment(call, "mixed", A, null)).kind).toBe("published");
    expect(sees.get("mixed")).toBe(A.feedback);
  });
});

it("two lost bulk publications of different works are both repeated with their own keys", async () => {
  const { call, state, keys } = server();
  const port = objavaPort(call);
  state.lose = 2;
  for (const works of [["first"], ["second"], ["first"], ["second"]]) await port.publish("a1", works, [null]);
  expect(keys[0]).not.toBe(keys[1]);
  expect(keys.slice(2)).toEqual(keys.slice(0, 2));
});

describe("a refusal says what is known", () => {
  it.each([[401, "signedOut"], [403, "notFound"], [409, "conflict"], [422, "invalid"]])("one work: %i of a repeated attempt leaves the earlier one unknown", async (status, kind) => {
    const { call, state } = server();
    const id = `refused-${status}`;
    state.refuse = status;
    expect(await publishAssessment(call, id, A, null)).toEqual({ kind });
    state.lose = 1;
    await publishAssessment(call, id, A, null);
    state.refuse = status;
    expect(await publishAssessment(call, id, A, null)).toEqual({ kind, unconfirmed: true });
  });
  it("one work: 429 means not published, but after a lost answer the outcome stays unknown", async () => {
    const { call, state } = server();
    state.refuse = 429;
    expect(await publishAssessment(call, "limited", A, null)).toEqual({ kind: "unavailable" });
    state.lose = 1;
    await publishAssessment(call, "limited", A, null);
    state.refuse = 429;
    expect((await publishAssessment(call, "limited", A, null)).kind).toBe("unconfirmed");
  });
});

it("the order repeats only for the same content with nothing in between, and never comes back", () => {
  const first = publicationOrder("order", "a");
  expect(publicationOrder("order", "a")).toBe(first);
  expect(publicationOrder("order-2", "a")).not.toBe(first);
  expect(publicationOrder("order", "a")).toBe(first);
  const second = publicationOrder("order", "b");
  expect(new Set([first, second, publicationOrder("order", "a")]).size).toBe(3);
});
