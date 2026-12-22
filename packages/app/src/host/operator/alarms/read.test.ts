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

describe("readAlarms", () => {
  it("čita alarme i incidente zajedno", async () => {
    const { options } = stub({ [GET_A]: () => Response.json({ alarms: [alarm], truncated: false }), [GET_I]: () => Response.json({ incidents: [incident], journal: [], truncated: true }) });
    const read = await readAlarms(options);
    expect(read).toMatchObject({ kind: "ready", data: { truncated: true } });
    if (read.kind === "ready") expect(read.data.alarms).toHaveLength(1);
  });

  it("prazan odgovor je stanje „prazno”, ne greška", async () => {
    const { options } = stub({ [GET_A]: () => Response.json({ alarms: [], truncated: false }), [GET_I]: () => Response.json({ incidents: [], journal: [], truncated: false }) });
    expect(await readAlarms(options)).toEqual({ kind: "ready", data: { alarms: [], incidents: [], journal: [], truncated: false } });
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
  it("potvrda šalje samo alarmId i javlja je li išta promijenjeno", async () => {
    const { seen, options } = stub({ "POST /api/v1/ops/alarms/acknowledgments": () => Response.json({ alarmId: ID, acknowledgedAt: "2026-12-01T09:30:00.000Z", acknowledgedBy: INC, changed: false }) });
    expect(await acknowledgeAlarm(ID, options)).toEqual({ kind: "done", changed: false });
    expect(seen[0]?.body).toEqual({ alarmId: ID });
  });

  it("otvaranje incidenta: za sve ustanove, prazna poruka ide kao null", async () => {
    const { seen, options } = stub({ "POST /api/v1/ops/incidents": () => Response.json(incident) });
    expect(await openIncident({ alarmId: ID, state: "investigating", note: "bilješka", publicMessage: "" }, options)).toEqual({ kind: "done", changed: true });
    expect(seen[0]?.body).toEqual({ institutionId: null, alarmId: ID, state: "investigating", note: "bilješka", publicMessage: null, requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
  });

  it("izmjena incidenta šalje stanje, bilješku i poruku", async () => {
    const { seen, options } = stub({ "POST /api/v1/ops/incidents/updates": () => Response.json({ ...incident, state: "resolved", publicMessage: "Riješeno." }) });
    expect((await updateIncident({ incidentId: INC, state: "resolved", note: "n", publicMessage: "Riješeno." }, options)).kind).toBe("done");
    expect(seen[0]?.body).toEqual({ incidentId: INC, state: "resolved", note: "n", publicMessage: "Riješeno.", requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
  });

  it("nepoznat ishod zadržava ključ zahtjeva, a promjena polja i odbijanje daju novi", async () => {
    let status = 503;
    const { seen, options } = stub(Object.fromEntries(["", "/updates"].map((end) => [`POST /api/v1/ops/incidents${end}`, () => Response.json({ error: "x" }, { status })])));
    const keyOf = async (send: () => Promise<unknown>) => { await send(); return (seen.at(-1)!.body as { requestKey: string }).requestKey; };
    const open = { alarmId: ID, state: "investigating", note: "a", publicMessage: "" } as const;
    const update = { incidentId: INC, state: "investigating", note: "a", publicMessage: "" } as const;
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

  it("403, 422, 404 i prekid nikad nisu „done”", async () => {
    const reply = (status: number) => stub({ "POST /api/v1/ops/alarms/acknowledgments": () => Response.json({ error: "x" }, { status }) }).options;
    expect((await acknowledgeAlarm(ID, reply(403))).kind).toBe("denied");
    expect((await acknowledgeAlarm(ID, reply(422))).kind).toBe("invalid");
    expect((await acknowledgeAlarm(ID, reply(404))).kind).toBe("failed");
    expect((await acknowledgeAlarm(ID, { baseUrl, fetchImpl: (async () => { throw new Error("net"); }) as typeof fetch })).kind).toBe("failed");
  });
});
