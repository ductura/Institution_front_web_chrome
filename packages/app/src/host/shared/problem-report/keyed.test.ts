// ARH-S9b: a problem report sent again after a lost answer repeats its requestKey. Made-up texts only.
import { expect, it } from "vitest";

import { keyedFormView, keyedReportCall } from "./keyed";
import { problemReportHr } from "./messages.hr";

const report = (description: string) => ({ appVersion: "0.1.0", browser: { family: "chromium", major: 120 }, category: "technical", description, route: "/student", syncState: null }) as const;
type Body = ReturnType<typeof report> & { requestKey: string };

/** One send to a server that answers as told ("lost" breaks the connection); returns what went out and what the form got. */
async function send(place: "help" | "barrier", description: string, status: number | "lost", answer: unknown = { error: "x" }) {
  const bodies: Body[] = [];
  const fetchImpl = (async (_: RequestInfo | URL, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)) as Body);
    if (status === "lost") throw new TypeError("offline");
    return new Response(JSON.stringify(answer), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  const reply = await keyedReportCall(place, { baseUrl: "https://app.test", fetchImpl })("support.problem-report.post", { body: report(description) } as never);
  expect(bodies).toHaveLength(1);
  return { reply, key: bodies[0]!.requestKey, body: bodies[0]! };
}

it("repeats the key while the outcome is unknown and answers each such case as a 503", async () => {
  const first = await send("help", "Prvi opis.", "lost");
  expect(first.body).toEqual({ ...report("Prvi opis."), requestKey: expect.stringMatching(/^[0-9a-f-]{36}$/) });
  expect(first.reply).toEqual({ ok: false, status: 503 });
  for (const [status, answer] of [[500, undefined], [201, { reference: null }]] as const) {
    const again = await send("help", "Prvi opis.", status, answer);
    expect(again).toMatchObject({ key: first.key, reply: { ok: false, status: 503 } });
  }
  const saved = await send("help", "Prvi opis.", 201, { reference: "PR-0123456789" });
  expect(saved).toMatchObject({ key: first.key, reply: { ok: true, status: 201, body: { reference: "PR-0123456789" } } });
  expect((await send("help", "Prvi opis.", "lost")).key).not.toBe(first.key);
});

it("a 422 is final and keeps its own reason; the same report then goes with a new key", async () => {
  const first = await send("help", "Drugi opis.", 503);
  const refused = await send("help", "Drugi opis.", 422, { error: "invalid_input" });
  expect(refused).toMatchObject({ key: first.key, reply: { ok: false, status: 422 } });
  expect((await send("help", "Drugi opis.", 503)).key).not.toBe(first.key);
});

it("a refusal after a lost answer stays a 503, unless it is a sign-out; a first refusal keeps its own status", async () => {
  expect((await send("help", "Peti opis.", 429, { error: "too_many_attempts" })).reply).toMatchObject({ ok: false, status: 429 });
  for (const [status, shown] of [[429, 503], [403, 503], [404, 503], [401, 401]] as const) {
    const first = await send("help", `Šesti opis ${status}.`, 503);
    expect(await send("help", `Šesti opis ${status}.`, status, { error: "x" })).toMatchObject({ key: first.key, reply: { ok: false, status: shown } });
  }
});

it("the two forms never share a key, and another text takes its own", async () => {
  const help = await send("help", "Treći opis.", 503);
  expect((await send("barrier", "Treći opis.", 503)).key).not.toBe(help.key);
  expect((await send("help", "Treći opis, dopunjen.", 503)).key).not.toBe(help.key);
});

it("says the outcome is not known only for the unknown outcomes", () => {
  const view = (messageKey: string) => keyedFormView({ category: "technical", description: "Opis.", step: { kind: "failed", lead: "support.failedLead", messageKey, retryAt: null } } as never, 0).alert;
  for (const kind of ["network", "timeout", "unavailable", "unknown"]) expect(view(`support.failure.${kind}`)).toBe(problemReportHr.unconfirmed);
  expect(view("support.failure.rateLimited")).not.toBe(problemReportHr.unconfirmed);
});
