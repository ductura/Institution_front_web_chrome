import { describe, expect, it } from "vitest";

import { answerOf, json } from "../operator/app-switch/fixtures";
import { readAppState, stopCovers } from "./app-state";

/** A transport that answers with `answer` and records the paths asked. */
function transport(answer: () => Response | Promise<Response>) {
  const paths: string[] = [];
  const fetchImpl = (async (input: RequestInfo | URL) => {
    paths.push(new URL(String(input instanceof Request ? input.url : input)).pathname);
    return answer();
  }) as typeof fetch;
  return { paths, options: { baseUrl: "http://localhost", fetchImpl } };
}

describe("OPER-PREKIDAC: the entry screen reads the switch (platform.app-state.get)", () => {
  it("stays stopped with the operator's message for the users", async () => {
    const { paths, options } = transport(() => answerOf("platform.app-state.get", "stopped-with-message"));
    expect(await readAppState(options)).toEqual({ kind: "stopped", reason: "Nadogradnja sustava, vraćamo se u 18:00." });
    expect(paths).toEqual(["/api/v1/app-state"]);
  });

  it("stays stopped without a message line when the operator gave none", async () => {
    expect(await readAppState(transport(() => json({ state: "stopped", message: null, changedAt: "2026-12-10T16:30:00.000Z" })).options)).toEqual({ kind: "stopped" });
  });

  it("lets the user in when running, and when the read fails (the server refuses work itself)", async () => {
    expect(await readAppState(transport(() => answerOf("platform.app-state.get", "running-before-any-switch")).options)).toEqual({ kind: "running" });
    expect(await readAppState(transport(() => answerOf("platform.app-state.get", "running-again")).options)).toEqual({ kind: "running" });
    expect(await readAppState(transport(() => answerOf("platform.app-state.get", "unavailable")).options)).toEqual({ kind: "running" });
    expect(await readAppState(transport(() => json({ state: "paused", message: null, changedAt: null })).options)).toEqual({ kind: "running" });
    expect(await readAppState(transport(() => Promise.reject(new TypeError("offline"))).options)).toEqual({ kind: "running" });
  });

  it("lets the user in when the server does not answer in time", async () => {
    const started = Date.now();
    expect(await readAppState(transport(() => new Promise<Response>(() => {})).options, 30)).toEqual({ kind: "running" });
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it("still waits for an answer that comes within the time", async () => {
    const slow = () => new Promise<Response>((done) => setTimeout(() => done(answerOf("platform.app-state.get", "stopped-with-message")), 20));
    expect(await readAppState(transport(slow).options, 1000)).toMatchObject({ kind: "stopped" });
  });
});

describe("OPER-PREKIDAC: what a stop covers", () => {
  const stopped = { kind: "stopped", reason: "Poruka." } as const;
  it("covers every page, signed in or not, but the switch's own page", () => {
    for (const path of ["/aplikacija", "/aplikacija/", "/aplikacija/prijava", "/aplikacija/student/moji-zadaci", "/aplikacija/operater/stanje-sustava", "/aplikacija/operater/prekidac-aplikacije-x", "/operater/prekidac-aplikacije"]) {
      expect(stopCovers(stopped, path), path).toBe(true);
    }
    expect(stopCovers(stopped, "/aplikacija/operater/prekidac-aplikacije")).toBe(false);
    expect(stopCovers(stopped, "/aplikacija/operater/prekidac-aplikacije/")).toBe(false);
  });

  it("covers nothing while the app runs", () => {
    expect(stopCovers({ kind: "running" }, "/aplikacija/student/moji-zadaci")).toBe(false);
  });
});
