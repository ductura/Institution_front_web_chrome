import { describe, expect, it } from "vitest";

import { afterSteps, readAfterStage } from "./after-stage";

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const options = (answer: () => Response) => ({ baseUrl: "https://ductura.example.invalid", fetchImpl: async () => answer() });

describe("readAfterStage", () => {
  it("reads the stage and the defence time the server holds", async () => {
    const read = await readAfterStage("izmisljeni-rad-0001", options(() => json(200, { stage: "defense_scheduled", defenseAt: "2026-12-10T09:00:00.000Z", changedBy: null, changedAt: "2026-12-01T09:00:00.000Z", changedByPart: "mentor" })));
    expect(read).toEqual({ kind: "ok", stage: "defense_scheduled", defenseAt: "2026-12-10T09:00:00.000Z" });
  });
  it("treats 404 as a work without a mentorship, never as a stage", async () => {
    expect(await readAfterStage("izmisljeni-rad-0001", options(() => json(404, { code: "not_found" })))).toEqual({ kind: "none" });
  });
  it("says unavailable for any other failure or a thrown request", async () => {
    expect(await readAfterStage("izmisljeni-rad-0001", options(() => json(503, { code: "unavailable" })))).toEqual({ kind: "unavailable" });
    expect(await readAfterStage("izmisljeni-rad-0001", { baseUrl: "https://ductura.example.invalid", fetchImpl: async () => { throw new Error("offline"); } })).toEqual({ kind: "unavailable" });
  });
});

describe("afterSteps", () => {
  it("lights the steps up to the stage", () => {
    expect(afterSteps("none").map((s) => s.on)).toEqual([false, false, false]);
    expect(afterSteps("submitted_to_office").map((s) => s.on)).toEqual([true, false, false]);
    expect(afterSteps("defended").map((s) => s.on)).toEqual([true, true, true]);
  });
});