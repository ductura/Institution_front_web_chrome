// NZ-13: the state of the enrolment code, its revocation and the deadline the teacher chooses. Invented data only.
import { afterEach, describe, expect, it, vi } from "vitest";

import { createApi } from "../../../../../../src/client/api";
import { canRevoke, chosenInstant, codeStateOf, codeStateText, revocationOf } from "./code-state";

const NOW = Date.parse("2026-11-24T10:00:00.000Z");
const ok = (body: unknown) => ({ ok: true, body }) as const;

describe("codeStateOf", () => {
  it("reads a code that is still valid and one that has expired", () => {
    expect(codeStateOf(ok({ current: { validUntil: "2026-12-01T22:59:00.000Z" } }), NOW)).toEqual({ kind: "valid", validUntil: "2026-12-01T22:59:00.000Z" });
    expect(codeStateOf(ok({ current: { validUntil: "2026-11-01T22:59:00.000Z" } }), NOW).kind).toBe("expired");
  });
  it("reads no code as none, never as unknown", () => {
    expect(codeStateOf(ok({ current: null }), NOW)).toEqual({ kind: "none" });
  });
  it("a failed or broken answer is unknown, never none", () => {
    expect(codeStateOf({ ok: false, status: 503 }, NOW).kind).toBe("unknown");
    expect(codeStateOf(ok({}), NOW).kind).toBe("unknown");
    expect(codeStateOf(ok(null), NOW).kind).toBe("unknown");
    expect(codeStateOf(ok({ current: { validUntil: "sutra" } }), NOW).kind).toBe("unknown");
  });
});

describe("codeStateText and canRevoke", () => {
  it("says the deadline in Zagreb time and offers revocation only while valid", () => {
    const valid = codeStateOf(ok({ current: { validUntil: "2026-12-01T22:59:00.000Z" } }), NOW);
    expect(codeStateText(valid)).toBe("Vrijedi do 1. 12. 2026. u 23:59.");
    expect(canRevoke(valid)).toBe(true);
    const expired = codeStateOf(ok({ current: { validUntil: "2026-11-01T22:59:00.000Z" } }), NOW);
    expect(codeStateText(expired)).toBe("Istekao 1. 11. 2026. u 23:59.");
    expect(canRevoke(expired)).toBe(false);
    expect(codeStateText({ kind: "none" })).toBe("Nema izdanog koda.");
    expect(canRevoke({ kind: "none" })).toBe(false);
    expect(canRevoke({ kind: "unknown" })).toBe(false);
    // A failed or broken read never claims a state the server did not give.
    expect(codeStateText({ kind: "unknown" })).toContain("nije dostupno");
  });
});

describe("revocationOf", () => {
  it("maps the answers", () => {
    expect(revocationOf(ok({ revoked: true }))).toBe("revoked");
    expect(revocationOf(ok({ revoked: false }))).toBe("nothing");
    expect(revocationOf(ok({}))).toBe("unavailable");
    expect(revocationOf({ ok: false, status: 401 })).toBe("signedOut");
    expect(revocationOf({ ok: false, status: 403 })).toBe("forbidden");
    expect(revocationOf({ ok: false, status: 503 })).toBe("unavailable");
  });
});

describe("chosenInstant", () => {
  it("takes a future Zagreb minute and refuses an empty, impossible or past one", () => {
    expect(chosenInstant("2026-12-14T23:59", NOW)).toEqual({ ok: true, instant: "2026-12-14T22:59:00.000Z" });
    expect(chosenInstant("", NOW).ok).toBe(false);
    expect(chosenInstant("2026-02-30T10:00", NOW).ok).toBe(false);
    expect(chosenInstant("2026-11-01T10:00", NOW).ok).toBe(false);
  });

  it("refuses anything that is not one existing minute", () => {
    for (const value of ["bad", "2026-12-02", "2026-12-02T10:00:01", "2026-12-02T10:00Z", "0000-01-01T10:00",
      "2027-02-29T10:00", "2027-04-31T10:00", "2027-13-01T10:00", "2026-12-02T24:00", "2026-12-02T10:60",
      // The hour the spring change skips.
      "2027-03-28T02:30"]) {
      expect(chosenInstant(value, NOW).ok, value).toBe(false);
    }
  });

  describe("reads the minute in Zagreb", () => {
    afterEach(() => { vi.unstubAllEnvs(); });
    it.each(["Europe/Zagreb", "America/New_York", "Asia/Tokyo"])("with the device in %s", (zone) => {
      vi.stubEnv("TZ", zone);
      for (const [value, instant] of [
        ["2028-02-29T10:07", "2028-02-29T09:07:00.000Z"],
        ["2027-03-28T03:30", "2027-03-28T01:30:00.000Z"],
        // The hour the autumn change repeats: the first of the two.
        ["2027-10-31T02:30", "2027-10-31T00:30:00.000Z"],
        ["2027-10-31T03:30", "2027-10-31T02:30:00.000Z"],
      ]) {
        expect(chosenInstant(value!, NOW), value).toEqual({ ok: true, instant });
      }
    });
  });
});

describe("the request for a new code", () => {
  const send = (courseId: string, validUntil: string) => {
    const fetchImpl = vi.fn(async (_url: URL | RequestInfo) => new Response("{}", { status: 500 }));
    return createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl })("institution.enrollment-code.post", {
      params: { courseId }, query: undefined, body: { validUntil },
    }).then((answer) => ({ answer, fetchImpl }));
  };
  const COURSE = "00000000-0000-4000-8000-0000000000c1";
  const UNTIL = "2026-12-02T09:00:00.000Z";

  it("goes to the chosen course", async () => {
    const { fetchImpl } = await send(COURSE, UNTIL);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(String(fetchImpl.mock.calls[0]![0])).toContain(COURSE);
  });
  it.each([["a forged course id", "../auth/logout", UNTIL], ["a malformed instant", COURSE, "2026-12-02"]])("never leaves with %s", async (_name, courseId, validUntil) => {
    const { answer, fetchImpl } = await send(courseId, validUntil);
    expect(answer).toEqual({ ok: false, status: 0, code: "client_rejected" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
