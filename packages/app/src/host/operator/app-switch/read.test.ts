import { describe, expect, it } from "vitest";

import { answerOf, bodyOf, json } from "./fixtures";
import { flipSwitch, readSwitch } from "./read";

type Seen = { method: string; path: string; body: unknown };
/** A transport that answers every request with `answer` and records it. */
function transport(answer: () => Response | Promise<Response>) {
  const seen: Seen[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    seen.push({ method: init?.method ?? "GET", path: url.pathname, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
    return answer();
  }) as typeof fetch;
  return { seen, options: { baseUrl: "http://localhost", fetchImpl } };
}

describe("OPER-PREKIDAC: the read of the switch (ops.app-state.get)", () => {
  it("reads the state and its changes from the operator's route", async () => {
    const { seen, options } = transport(() => answerOf("ops.app-state.get", "log"));
    const read = await readSwitch(options);
    expect(seen).toEqual([{ method: "GET", path: "/api/v1/ops/app-state", body: undefined }]);
    expect(read.kind).toBe("ready");
    if (read.kind === "ready") {
      expect(read.data.current.state).toBe("stopped");
      expect(read.data.changes.length).toBeGreaterThan(0);
    }
  });

  it("reads a switch never changed as running, with no changes", async () => {
    const { options } = transport(() => answerOf("ops.app-state.get", "empty-log"));
    expect(await readSwitch(options)).toEqual({ kind: "ready", data: { current: { state: "running", message: null, changedAt: null }, changes: [] } });
  });

  it("shows a refusal as refused and anything else short of the contract as unavailable, never as an empty switch", async () => {
    expect(await readSwitch(transport(() => answerOf("ops.app-state.get", "forbidden")).options)).toEqual({ kind: "forbidden" });
    expect(await readSwitch(transport(() => answerOf("ops.app-state.get", "unavailable")).options)).toEqual({ kind: "unavailable" });
    expect(await readSwitch(transport(() => json({ current: { state: "paused" }, changes: [] })).options)).toEqual({ kind: "unavailable" });
    expect(await readSwitch(transport(() => Promise.reject(new TypeError("offline"))).options)).toEqual({ kind: "unavailable" });
  });
});

describe("OPER-PREKIDAC: flipping the switch (ops.app-state.put)", () => {
  it("stops with the reason and the users' message", async () => {
    const { seen, options } = transport(() => answerOf("ops.app-state.put", "stop"));
    const answer = await flipSwitch({ state: "stopped", reason: "Planirana nadogradnja baze.", message: "Nadogradnja sustava, vraćamo se u 18:00." }, options);
    expect(seen).toEqual([{ method: "PUT", path: "/api/v1/ops/app-state", body: { state: "stopped", reason: "Planirana nadogradnja baze.", message: "Nadogradnja sustava, vraćamo se u 18:00." } }]);
    expect(answer).toMatchObject({ kind: "confirmed", change: { state: "stopped", changeId: 2 } });
  });

  it("stops without a message and starts without one: the field is left out, never sent empty", async () => {
    const stop = transport(() => answerOf("ops.app-state.put", "stop"));
    await flipSwitch({ state: "stopped", reason: "Hitni popravak.", message: null }, stop.options);
    expect(stop.seen[0]?.body).toEqual({ state: "stopped", reason: "Hitni popravak." });
    const start = transport(() => answerOf("ops.app-state.put", "start-without-message"));
    const answer = await flipSwitch({ state: "running", reason: "Nadogradnja gotova.", message: "ne šalje se" }, start.options);
    expect(start.seen[0]?.body).toEqual({ state: "running", reason: "Nadogradnja gotova." });
    expect(answer).toMatchObject({ kind: "confirmed", change: { state: "running" } });
  });

  it("names each refusal of the contract", async () => {
    const ask = { state: "stopped", reason: "Razlog.", message: null } as const;
    expect(await flipSwitch(ask, transport(() => answerOf("ops.app-state.put", "forbidden")).options)).toEqual({ kind: "refused", reason: "forbidden" });
    expect(await flipSwitch(ask, transport(() => answerOf("ops.app-state.put", "no-change")).options)).toEqual({ kind: "refused", reason: "conflict" });
    expect(await flipSwitch(ask, transport(() => answerOf("ops.app-state.put", "no-reason")).options)).toEqual({ kind: "refused", reason: "invalid" });
    expect(await flipSwitch(ask, transport(() => answerOf("ops.app-state.put", "unavailable")).options)).toEqual({ kind: "refused", reason: "unavailable" });
  });

  it("never reads as done without the server's confirmation of the asked state", async () => {
    const ask = { state: "stopped", reason: "Razlog.", message: null } as const;
    // The mutation guard's 403 is not the account's refusal.
    expect(await flipSwitch(ask, transport(() => answerOf("ops.app-state.put", "origin-missing")).options)).toEqual({ kind: "unconfirmed" });
    expect(await flipSwitch(ask, transport(() => answerOf("ops.app-state.put", "body-timeout")).options)).toEqual({ kind: "unconfirmed" });
    // A 200 that confirms the other state is not this change.
    expect(await flipSwitch(ask, transport(() => answerOf("ops.app-state.put", "start-without-message")).options)).toEqual({ kind: "unconfirmed" });
    const broken = bodyOf("ops.app-state.put", "stop") as { change: Record<string, unknown> };
    delete broken.change.reason;
    expect(await flipSwitch(ask, transport(() => json(broken)).options)).toEqual({ kind: "unconfirmed" });
    expect(await flipSwitch(ask, transport(() => Promise.reject(new TypeError("offline"))).options)).toEqual({ kind: "unconfirmed" });
  });
});
