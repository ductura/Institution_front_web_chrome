import { describe, expect, it } from "vitest";

import { acknowledgeAlarm, openIncident, readAlarms, updateIncident } from "./read";

const ID = "00000000-0000-4000-8000-000000000001";
const INC = "10000000-0000-4000-8000-000000000001";
const alarm = { alarmId: ID, kind: "ready_database", category: "operational", firstRaisedAt: "2026-12-01T08:00:00.000Z", lastRaisedAt: "2026-12-01T09:00:00.000Z", raiseCount: 2, resolvedAt: null, acknowledgedAt: null, acknowledgedBy: null };
const incident = { incidentId: INC, institutionId: null, alarmId: ID, state: "investigating", publicMessage: null, openedAt: "2026-12-01T09:00:00.000Z", updatedAt: "2026-12-01T09:00:00.000Z", resolvedAt: null };

const baseUrl = "https://ductura.example.invalid";
type Seen = { method: string; path: string; body: unknown };
function stub(answers: Record<string, () => Response>) {
  const seen: Seen[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const path = new URL(request.url).pathname;
    const text = await request.clone().text();
    seen.push({ method: request.method, path, body: text === "" ? undefined : JSON.parse(text) });
    const answer = answers[`${request.method} ${path}`];
    return answer ? answer() : Response.json({ error: "not_found" }, { status: 404 });
  };
  return { seen, options: { baseUrl, fetchImpl } };
}

const GET_A = "GET /api/v1/ops/alarms";
const GET_I = "GET /api/v1/ops/incidents";

const SEEN = { state: "investigating", updatedAt: incident.updatedAt, entries: 1 } as const;
describe("readAlarms", () => {
  it("čita alarme i incidente zajedno", async () => {
    const { options } = stub({ [GET_A]: () => Response.json({ alarms: [alarm], truncated: false }), [GET_I]: () => Response.json({ incidents: [incident], journal: [], truncated: true }) });
    const read = await readAlarms(options);
    expect(read).toMatchObject({ kind: "ok", value: { truncated: true } });
    if (read.kind === "ok") expect(read.value.alarms).toHaveLength(1);
  });

  it("prazan odgovor je stanje „prazno”, ne greška", async () => {
    const { options } = stub({ [GET_A]: () => Response.json({ alarms: [], truncated: false }), [GET_I]: () => Response.json({ incidents: [], journal: [], truncated: false }) });
    expect(await readAlarms(options)).toEqual({ kind: "ok", value: { alarms: [], incidents: [], journal: [], truncated: false } });
  });

  it("403 na bilo kojem čitanju je odbijeno, ne prikazuje ništa", async () => {
    const { options } = stub({ [GET_A]: () => Response.json({ alarms: [alarm], truncated: false }), [GET_I]: () => Response.json({ error: "forbidden" }, { status: 403 }) });
    expect((await readAlarms(options)).kind).toBe("denied");
  });

  it("503 i prekid mreže su „nedostupno”", async () => {
    const { options } = stub({ [GET_A]: () => Response.json({ error: "unavailable" }, { status: 503 }), [GET_I]: () => Response.json({ incidents: [], journal: [], truncated: false }) });
    expect((await readAlarms(options)).kind).toBe("unavailable");
    const broken = { baseUrl, fetchImpl: (async () => { throw new Error("net"); }) as typeof fetch };
    expect((await readAlarms(broken)).kind).toBe("unavailable");
  });
});

describe("zapisi", () => {
  it("potvrda šalje samo alarmId i javlja odgovor poslužitelja", async () => {
    const { seen, options } = stub({ "POST /api/v1/ops/alarms/acknowledgments": () => Response.json({ alarmId: ID, acknowledgedAt: "2026-12-01T09:30:00.000Z", acknowledgedBy: INC, changed: false }) });
    expect(await acknowledgeAlarm(ID, options)).toMatchObject({ kind: "done", result: { body: { changed: false } } });
    expect(seen[0]?.body).toEqual({ alarmId: ID });
  });

  it("otvaranje incidenta: za sve ustanove, prazna poruka ide kao null", async () => {
    const { seen, options } = stub({ "POST /api/v1/ops/incidents": () => Response.json(incident) });
    expect(await openIncident({ alarmId: ID, state: "investigating", note: "bilješka", publicMessage: "" }, options)).toMatchObject({ kind: "done" });
    expect(seen[0]?.body).toEqual({ institutionId: null, alarmId: ID, state: "investigating", note: "bilješka", publicMessage: null, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
  });

  it("izmjena incidenta šalje stanje, bilješku i poruku", async () => {
    const { seen, options } = stub({ "POST /api/v1/ops/incidents/updates": () => Response.json({ ...incident, state: "resolved", publicMessage: "Riješeno." }) });
    expect((await updateIncident({ incidentId: INC, state: "resolved", note: "n", publicMessage: "Riješeno.", seen: SEEN }, options)).kind).toBe("done");
    expect(seen[0]?.body).toEqual({ incidentId: INC, state: "resolved", note: "n", publicMessage: "Riješeno.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
  });

  it.each([["drugi incident", { incidentId: ID, state: "resolved" }], ["drugo stanje", { state: "monitoring" }]])("odgovor koji nosi %s ne potvrđuje izmjenu incidenta", async (_, over) => {
    const { options } = stub({ "POST /api/v1/ops/incidents/updates": () => Response.json({ ...incident, ...over }) });
    expect((await updateIncident({ incidentId: INC, state: "resolved", note: "n", publicMessage: "", seen: SEEN }, options)).kind).toBe("unconfirmed");
  });

  it("nepoznat ishod zadržava ključ zahtjeva, a promjena polja i odbijanje daju novi", async () => {
    let status = 503;
    const { seen, options } = stub(Object.fromEntries(["", "/updates"].map((end) => [`POST /api/v1/ops/incidents${end}`, () => Response.json({ error: "x" }, { status })])));
    const keyOf = async (send: () => Promise<unknown>) => { await send(); return (seen.at(-1)!.body as { requestKey: string }).requestKey; };
    const open = { alarmId: ID, state: "investigating", note: "a", publicMessage: "" } as const;
    const update = { incidentId: INC, state: "investigating", note: "a", publicMessage: "", seen: SEEN } as const;
    const cases = [
      (change: object) => openIncident({ ...open, ...change }, options),
      (change: object) => updateIncident({ ...update, ...change }, options),
    ];
    for (const [index, send] of cases.entries()) {
      status = 503;
      const first = await keyOf(() => send({}));
      expect(await keyOf(() => send({}))).toBe(first);
      status = index === 0 ? 422 : 409;
      expect(await keyOf(() => send({}))).toBe(first);
      status = 503;
      const keys = [first, await keyOf(() => send({}))];
      for (const change of [index === 0 ? { alarmId: INC } : { incidentId: ID }, { state: "identified" }, { note: "b" }, { publicMessage: "Poruka." }]) keys.push(await keyOf(() => send(change)));
      expect(new Set(keys).size).toBe(6);
    }
  });

  it("isti zapis nakon izgubljenog odgovora i novijeg stanja incidenta je nova promjena, a viđeno stanje ne ide na poslužitelj", async () => {
    const { seen, options } = stub({ "POST /api/v1/ops/incidents/updates": () => Response.json({ error: "x" }, { status: 503 }) });
    const send = async (from: object) => {
      await updateIncident({ incidentId: ID, state: "monitoring", note: "vraćeno", publicMessage: "", seen: { ...SEEN, ...from } }, options);
      return seen.at(-1)!.body as { requestKey: string };
    };
    const lost = await send({});
    expect(lost).not.toHaveProperty("seen");
    expect((await send({})).requestKey).toBe(lost.requestKey);
    const keys = [lost.requestKey, (await send({ state: "identified" })).requestKey, (await send({ entries: 2 })).requestKey, (await send({ updatedAt: "2026-12-01T10:00:00.000Z" })).requestKey];
    expect(new Set(keys).size).toBe(4);
  });

  it("odbijanje nakon nepoznatog ishoda ne tvrdi da ništa nije zapisano", async () => {
    let answer = () => Response.json({ error: "x" }, { status: 503 });
    const { options } = stub({ "POST /api/v1/ops/incidents": () => answer(), "POST /api/v1/ops/incidents/updates": () => answer() });
    const sends = [
      () => openIncident({ alarmId: INC, state: "investigating", note: "odbijeno", publicMessage: "" }, options),
      () => updateIncident({ incidentId: INC, state: "monitoring", note: "odbijeno", publicMessage: "", seen: SEEN }, options),
    ];
    for (const send of sends) {
      answer = () => Response.json({ error: "forbidden" }, { status: 403 });
      expect(await send()).toMatchObject({ kind: "refused", status: 403 });
      answer = () => Response.json({ error: "x" }, { status: 503 });
      expect(await send()).toEqual({ kind: "unconfirmed" });
      answer = () => Response.json({ error: "forbidden" }, { status: 403 });
      expect(await send()).toMatchObject({ kind: "refused", status: 403, unconfirmed: true });
      answer = () => Response.json({ error: "invalid_input" }, { status: 422 });
      expect(await send()).toMatchObject({ kind: "refused", status: 422, unconfirmed: true });
      expect(await send()).not.toHaveProperty("unconfirmed");
    }
  });

  it("403, 422, 404, 503 i prekid nikad nisu „done”", async () => {
    const reply = (status: number) => stub({ "POST /api/v1/ops/alarms/acknowledgments": () => Response.json({ error: "x" }, { status }) }).options;
    expect(await acknowledgeAlarm(ID, reply(403))).toMatchObject({ kind: "refused", status: 403 });
    expect(await acknowledgeAlarm(ID, reply(422))).toMatchObject({ kind: "refused", status: 422 });
    expect(await acknowledgeAlarm(ID, reply(404))).toMatchObject({ kind: "refused", status: 404 });
    expect((await acknowledgeAlarm(ID, reply(503))).kind).toBe("unconfirmed");
    expect((await acknowledgeAlarm(ID, { baseUrl, fetchImpl: (async () => { throw new Error("net"); }) as typeof fetch })).kind).toBe("unconfirmed");
  });
});
