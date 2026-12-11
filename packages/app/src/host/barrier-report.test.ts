import { describe, expect, it } from "vitest";

import { createBarrierCall } from "../../app/(host)/pristupacnost/BarrierReport";
import { statementEn, statementHr } from "../../app/(host)/pristupacnost/statement";

const body = { appVersion: "0.1.0", browser: { family: "other", major: null }, category: "technical", description: "Gumb nema naziv.", route: null, syncState: null } as const;

describe("barrier report", () => {
  it("marks the description and changes nothing else of the wire body", async () => {
    const seen: unknown[] = [];
    const call = createBarrierCall("[pristupačnost] ", async (_id, input) => {
      seen.push(input.body);
      return { ok: true, status: 201, body: {} };
    });
    await call("support.problem-report.post", { body });
    expect(seen).toEqual([{ ...body, description: "[pristupačnost] Gumb nema naziv." }]);
  });

  it("has the same texts in both languages", () => {
    expect(Object.keys(statementEn.barrier)).toEqual(Object.keys(statementHr.barrier));
    for (const v of Object.values(statementHr.barrier)) expect(v.trim()).not.toBe("");
  });
});
