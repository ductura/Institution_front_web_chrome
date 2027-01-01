import { describe, expect, it, vi } from "vitest";

import type { SecondFactorState, StateRead } from "./second-factor";
import { withStepUp } from "./with-step-up";

const ASKED = { kind: "denied", reason: "second_factor_required" } as const;
const state = (over: Partial<SecondFactorState> = {}): StateRead =>
  ({ kind: "ready", state: { required: false, totp: "active", webauthn: false, confirmed: true, recoveryCodesLeft: 8, locked: false, ...over } });

type Result = { kind: "ok" } | { kind: "denied"; reason?: string } | { kind: "conflict" };
async function run(answers: Result[], read: StateRead, confirmed = true) {
  const call = vi.fn(async () => answers.shift()!);
  const confirm = vi.fn(async () => confirmed);
  const port = { read: vi.fn(async () => read) };
  return { result: await withStepUp<Result>(call, "denied", confirm, port), call, confirm, port };
}

describe("withStepUp", () => {
  it("asks nothing when the server takes the action, or refuses it for something else", async () => {
    for (const answer of [{ kind: "ok" }, { kind: "conflict" }] as const) {
      const r = await run([answer], state());
      expect(r.result).toEqual(answer);
      expect(r.port.read).not.toHaveBeenCalled();
      expect(r.confirm).not.toHaveBeenCalled();
    }
  });

  it("asks for a fresh code although the session already counts as confirmed, then sends the same once more", async () => {
    const r = await run([ASKED, { kind: "ok" }], state({ confirmed: true }));
    expect(r.result).toEqual({ kind: "ok" });
    expect(r.confirm).toHaveBeenCalledTimes(1);
    expect(r.call).toHaveBeenCalledTimes(2);
  });

  it("does not ask twice: a second refusal is the answer", async () => {
    const r = await run([ASKED, ASKED], state());
    expect(r.result).toEqual(ASKED);
    expect(r.confirm).toHaveBeenCalledTimes(1);
  });

  it("sends nothing more when the person gives up", async () => {
    const r = await run([ASKED], state(), false);
    expect(r.result).toEqual({ kind: "stepUpCancelled" });
    expect(r.call).toHaveBeenCalledTimes(1);
  });

  it("names what stands in the way when no code can be given", async () => {
    expect((await run([ASKED], state({ totp: "none" }))).result).toEqual({ kind: "enrol" });
    expect((await run([ASKED], state({ locked: true }))).result).toEqual({ kind: "locked" });
    expect((await run([ASKED], { kind: "signedOut" })).result).toEqual(ASKED);
  });

  it("still asks when the state cannot be read: the server named the factor", async () => {
    expect((await run([ASKED, { kind: "ok" }], { kind: "unavailable" })).result).toEqual({ kind: "ok" });
  });

  it("without a reason asks only an unconfirmed session, so a plain refusal stays one", async () => {
    const plain = { kind: "denied" } as const;
    expect((await run([plain], state())).result).toEqual(plain);
    expect((await run([plain, { kind: "ok" }], state({ confirmed: false }))).result).toEqual({ kind: "ok" });
  });
});
