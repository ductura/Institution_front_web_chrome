import { describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../src/client/api";
import { questionnairePort } from "./port";

const ORIGIN = "https://ductura.example.invalid";
const course = "c0000000-0000-4000-8000-000000000001";
const id = "c0000000-0000-4000-8000-000000000002";
const q1 = "c0000000-0000-4000-8000-000000000003";
const full = { id, courseId: course, title: "Ogledno istraživanje: navike kompostiranja", state: "draft",
  questions: [{ id: q1, order: 1, kind: "single", text: "Kompostirate li?", options: [{ code: "da", label: "Da" }, { code: "ne", label: "Ne" }], scale: null }] };

function setup() {
  const transport = vi.fn<typeof fetch>();
  return { transport, port: questionnairePort(createApi({ baseUrl: ORIGIN, fetchImpl: transport })) };
}
const sent = (transport: ReturnType<typeof setup>["transport"]) =>
  transport.mock.calls.map(([url, init]) => [String(url).slice(ORIGIN.length), init?.method, init?.body ? JSON.parse(String(init.body)) : undefined]);

describe("questionnaire port", () => {
  it("calls the five operations of the author and the manual entry on their paths", async () => {
    const { transport, port } = setup();
    transport
      .mockResolvedValueOnce(Response.json({ questionnaires: [{ id, title: "T", state: "draft", createdOn: "2026-11-20", questionCount: 1, responseCount: 0 }] }))
      .mockResolvedValueOnce(Response.json(full))
      .mockResolvedValueOnce(Response.json(full, { status: 201 }))
      .mockResolvedValueOnce(Response.json(full))
      .mockResolvedValueOnce(Response.json({ id, state: "open" }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    const body = { title: "T", questions: [{ kind: "single" as const, text: "K?", options: [{ code: "da", label: "Da" }, { code: "ne", label: "Ne" }] }] };
    expect(await port.list(course)).toMatchObject({ kind: "ready", value: [{ id, responseCount: 0 }] });
    expect(await port.read(id)).toMatchObject({ kind: "ready", value: { id } });
    expect(await port.create(course, body)).toMatchObject({ kind: "ready" });
    expect(await port.change(id, body)).toMatchObject({ kind: "ready" });
    expect(await port.setState(id, "open")).toEqual({ kind: "ready", value: "open" });
    expect(await port.addSheet(id, [{ questionId: q1, value: "da" }])).toEqual({ kind: "ready", value: null });
    expect(sent(transport).map(([url, method]) => `${method} ${url}`)).toEqual([
      `GET /api/v1/teacher/courses/${course}/questionnaires`,
      `GET /api/v1/teacher/questionnaires/${id}`,
      `POST /api/v1/teacher/courses/${course}/questionnaires`,
      `PATCH /api/v1/teacher/questionnaires/${id}`,
      `POST /api/v1/teacher/questionnaires/${id}/state`,
      `POST /api/v1/teacher/questionnaires/${id}/responses/manual`,
    ]);
    expect(sent(transport)[2]![2]).toEqual({ ...body, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(sent(transport)[3]![2]).toEqual(body);
    expect(sent(transport)[4]![2]).toEqual({ state: "open" });
    expect(sent(transport)[5]![2]).toEqual({ answers: [{ questionId: q1, value: "da" }], requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
  });

  it("a sheet without a certain outcome is unknown and is sent again with the same key; other answers or a refusal take a new one", async () => {
    const { transport, port } = setup();
    const down = () => Response.json({ error: "unavailable" }, { status: 503 });
    transport
      .mockResolvedValueOnce(down())
      .mockRejectedValueOnce(new TypeError("network"))
      .mockResolvedValueOnce(Response.json({ error: "conflict" }, { status: 409 }))
      .mockResolvedValueOnce(down())
      .mockResolvedValueOnce(down());
    const results: unknown[] = [];
    for (const value of ["ne", "ne", "ne", "ne", "da"]) results.push(await port.addSheet(id, [{ questionId: q1, value }]));
    const unknown = { kind: "unknown" };
    // The refusal answers only the third request; one of the first two may have written the sheet.
    expect(results).toEqual([unknown, unknown, { kind: "unknown", why: "other" }, unknown, unknown]);
    const keys = sent(transport).map(([, , body]) => (body as { requestKey: string }).requestKey);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).toBe(keys[0]);
    expect(new Set(keys).size).toBe(3);
  });

  it("maps statuses: 401 signed out, 404 not found (also for another teacher's id), 409, 422, the rest unavailable", async () => {
    const { transport, port } = setup();
    const code = (status: number, error: string) => Response.json({ error }, { status });
    transport
      .mockResolvedValueOnce(code(401, "unauthorized"))
      .mockResolvedValueOnce(code(404, "not_found"))
      .mockResolvedValueOnce(code(409, "conflict"))
      .mockResolvedValueOnce(code(422, "invalid_input"))
      .mockResolvedValueOnce(code(503, "unavailable"))
      .mockResolvedValueOnce(code(500, "boom"));
    expect((await port.read(id)).kind).toBe("signedOut");
    expect((await port.read(id)).kind).toBe("notFound");
    expect((await port.setState(id, "closed")).kind).toBe("conflict");
    expect((await port.addSheet(id, [{ questionId: q1, value: "prvi put" }])).kind).toBe("invalid");
    expect((await port.list(course)).kind).toBe("unavailable");
    expect((await port.list(course)).kind).toBe("unavailable");
  });

  const draft = { title: "Ponovljeni upitnik", questions: [{ kind: "text" as const, text: "Zašto?" }] };

  it("repeats a new questionnaire with the same key until the outcome is known, and says unconfirmed meanwhile", async () => {
    const { transport, port } = setup();
    transport
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(Response.json({ error: "unavailable" }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ id: "nepotpuno" }, { status: 201 }))
      .mockResolvedValueOnce(Response.json({ error: "conflict" }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({ error: "invalid_input" }, { status: 422 }))
      .mockResolvedValueOnce(Response.json(full, { status: 201 }));
    const kinds: string[] = [];
    for (let i = 0; i < 6; i += 1) kinds.push((await port.create(course, draft)).kind);
    // The 409 follows lost answers, so what became of the first attempt is still not known; the 422 is of a new one.
    expect(kinds).toEqual(["unconfirmed", "unconfirmed", "unconfirmed", "unconfirmed", "invalid", "ready"]);
    const keys = sent(transport).map(([, , body]) => (body as { requestKey: string }).requestKey);
    expect(new Set(keys.slice(0, 4)).size).toBe(1);
    expect(new Set(keys.slice(3)).size).toBe(3);
  });

  it.each([[429, "unconfirmed"], [403, "unconfirmed"], [404, "unconfirmed"], [401, "signedOut"]] as const)("a %i after a lost answer reads as %s", async (status, kind) => {
    const { transport, port } = setup();
    const again = { ...draft, title: `${draft.title} ${status}` };
    transport
      .mockResolvedValueOnce(Response.json({ error: "unavailable" }, { status: 503 }))
      .mockResolvedValueOnce(Response.json({ error: "x" }, { status }));
    expect((await port.create(course, again)).kind).toBe("unconfirmed");
    expect((await port.create(course, again)).kind).toBe(kind);
  });

  it("says a write is unconfirmed when its answer is lost, and failed when it was refused", async () => {
    const { transport, port } = setup();
    transport
      .mockResolvedValueOnce(Response.json({ error: "unavailable" }, { status: 503 }))
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(Response.json({ error: "rate_limited" }, { status: 429 }));
    expect((await port.setState(id, "closed")).kind).toBe("unconfirmed");
    expect((await port.addSheet(id, [{ questionId: q1, value: "da" }])).kind).toBe("unknown");
    expect((await port.setState(id, "closed")).kind).toBe("unavailable");
  });

  it("never turns a broken answer, a broken connection or a refused input into an empty list", async () => {
    const { transport, port } = setup();
    transport.mockResolvedValueOnce(Response.json({ questionnaires: "none" })).mockRejectedValueOnce(new TypeError("offline"));
    expect((await port.list(course)).kind).toBe("unavailable");
    expect((await port.list(course)).kind).toBe("unavailable");
    expect((await port.read("nije-uuid")).kind).toBe("invalid");
    expect(transport).toHaveBeenCalledTimes(2);
  });
});
