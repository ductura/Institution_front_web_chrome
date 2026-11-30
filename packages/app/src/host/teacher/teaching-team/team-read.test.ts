// SKP-9: the teaching-team view is asked once per course; a 403 is remembered and never shown as an error.
// Invented data only.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { FORBIDDEN_MS, forgetTeamReads, readTeam } from "./team-read";

const COURSE = "00000000-0000-4000-8000-0000000000c1";
const OTHER = "00000000-0000-4000-8000-0000000000c2";
const forbidden = { ok: false, status: 403, code: "forbidden" };
const assistantView = { ok: true, status: 200, body: { role: "assistant", groups: [] } };
const call = (...answers: unknown[]) => {
  const fn = vi.fn();
  for (const answer of answers) fn.mockResolvedValueOnce(answer);
  return fn as unknown as Parameters<typeof readTeam>[1] & ReturnType<typeof vi.fn>;
};

describe("readTeam", () => {
  beforeEach(forgetTeamReads);

  it("asks a course the caller is not on once, and answers forbidden every time after", async () => {
    const api = call(forbidden);
    expect(await readTeam(COURSE, api)).toEqual({ kind: "forbidden" });
    expect(await readTeam(COURSE, api)).toEqual({ kind: "forbidden" });
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("shares one read between concurrent callers (card and overview)", async () => {
    const api = call(assistantView);
    const [a, b] = await Promise.all([readTeam(COURSE, api), readTeam(COURSE, api)]);
    expect(a).toBe(b);
    expect(a.kind).toBe("ready");
    expect(api).toHaveBeenCalledTimes(1);
  });

  it("does not remember a failure that may pass: the next read asks again", async () => {
    const api = call({ ok: false, status: 503, code: "unavailable" }, assistantView);
    expect(await readTeam(COURSE, api)).toEqual({ kind: "unavailable" });
    await Promise.resolve();
    expect((await readTeam(COURSE, api)).kind).toBe("ready");
    expect(api).toHaveBeenCalledTimes(2);
  });

  it("never keeps a view: a role or team change shows on the next read", async () => {
    const api = call(assistantView, assistantView);
    await readTeam(COURSE, api);
    await readTeam(COURSE, api);
    expect(api).toHaveBeenCalledTimes(2);
  });

  it("asks a 403 course again after FORBIDDEN_MS", async () => {
    let t = 1000;
    const api = call(forbidden, assistantView);
    expect(await readTeam(COURSE, api, () => t)).toEqual({ kind: "forbidden" });
    t += FORBIDDEN_MS - 1;
    expect(await readTeam(COURSE, api, () => t)).toEqual({ kind: "forbidden" });
    t += 1;
    expect((await readTeam(COURSE, api, () => t)).kind).toBe("ready");
    expect(api).toHaveBeenCalledTimes(2);
  });

  it("drops every remembered 403 once a read says the caller is signed out (another user may follow)", async () => {
    const api = call(forbidden, { ok: false, status: 401, code: "unauthorized" }, assistantView);
    expect(await readTeam(COURSE, api)).toEqual({ kind: "forbidden" });
    expect(await readTeam(OTHER, api)).toEqual({ kind: "signedOut" });
    await Promise.resolve();
    expect((await readTeam(COURSE, api)).kind).toBe("ready");
    expect(api).toHaveBeenCalledTimes(3);
  });

  it("keeps courses apart: a 403 on one does not hide another", async () => {
    const api = call(forbidden, assistantView);
    expect(await readTeam(COURSE, api)).toEqual({ kind: "forbidden" });
    expect((await readTeam(OTHER, api)).kind).toBe("ready");
  });
});
