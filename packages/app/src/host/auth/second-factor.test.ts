// IDE-2FA-WEB-LOGIKA: the second factor's rules and its port over the shared client, against invented answers.
import { describe, expect, it } from "vitest";

import { createApi } from "../../../../../src/client/api.ts";
import { failureOf, gateOf, recoveryCode, secondFactorPort, secretGroups, totpCode, type SecondFactorState } from "./second-factor";

const STATE: SecondFactorState = { required: true, totp: "active", webauthn: false, confirmed: false, recoveryCodesLeft: 9, locked: false };
const ready = (change: Partial<SecondFactorState>) => ({ kind: "ready", state: { ...STATE, ...change } }) as const;
const CODES = ["ABCD-EFGH-IJKL-MNOP", "QRST-UVWX-YZ23-4567", "AAAA-BBBB-CCCC-DDDD", "EEEE-FFFF-GGGG-HHHH", "IIII-JJJJ-KKKK-LLLL",
  "MMMM-NNNN-OOOO-PPPP", "QQQQ-RRRR-SSSS-TTTT", "UUUU-VVVV-WWWW-XXXX", "YYYY-ZZZZ-2222-3333", "4444-5555-6666-7777"];

describe("codes", () => {
  it("takes six digits, with spaces typed between them", () => {
    expect(totpCode("123456")).toBe("123456");
    expect(totpCode(" 123 456 ")).toBe("123456");
  });
  it("refuses anything else as a TOTP code", () => {
    for (const bad of ["", "12345", "1234567", "12345a", "١٢٣٤٥٦", "123-456"]) expect(totpCode(bad), bad).toBeNull();
  });
  it("writes a recovery code as the server gives it, whatever the case and dashes typed", () => {
    expect(recoveryCode("abcd efgh ijkl mnop")).toBe("ABCD-EFGH-IJKL-MNOP");
    expect(recoveryCode("ABCDEFGHIJKLMNOP")).toBe("ABCD-EFGH-IJKL-MNOP");
    expect(recoveryCode("ABCD--EFGH-IJKL-MNOP")).toBe("ABCD-EFGH-IJKL-MNOP");
  });
  it("refuses a recovery code with a letter outside base32 or of the wrong length", () => {
    for (const bad of ["ABCD-EFGH-IJKL-MNO0", "ABCD-EFGH-IJKL-MNO", "ABCD-EFGH-IJKL-MNOPQ", "ABCD-EFGH-IJKL-MNO1", ""]) expect(recoveryCode(bad), bad).toBeNull();
  });
  it("groups the secret by four for typing", () => {
    expect(secretGroups("A".repeat(32))).toBe(Array(8).fill("AAAA").join(" "));
  });
});

describe("gateOf", () => {
  it("lets a confirmed session through", () => expect(gateOf(ready({ confirmed: true }))).toBe("pass"));
  it("asks for the code when TOTP is on and the session is not confirmed", () => expect(gateOf(ready({}))).toBe("code"));
  it("asks for the code also where it is not required, once the person switched it on", () => expect(gateOf(ready({ required: false }))).toBe("code"));
  it("asks to switch it on when it is required and not on (none or begun)", () => {
    expect(gateOf(ready({ totp: "none" }))).toBe("enrol");
    expect(gateOf(ready({ totp: "pending" }))).toBe("enrol");
  });
  it("lets through an account that needs nothing and has nothing", () => expect(gateOf(ready({ required: false, totp: "none" }))).toBe("pass"));
  it("says locked before asking for a code", () => expect(gateOf(ready({ locked: true }))).toBe("locked"));
  it("never blocks on a read that failed: the server still refuses", () => {
    for (const kind of ["absent", "signedOut", "unavailable"] as const) expect(gateOf({ kind })).toBe("pass");
  });
  it("once the server refused for the factor, a failed read no longer passes, while a state that was read decides by itself", () => {
    expect(gateOf({ kind: "unavailable" }, true)).toBe("unavailable");
    expect(gateOf(ready({ required: false, totp: "none" }), true)).toBe("pass");
    expect(gateOf(ready({ required: true, totp: "none" }), true)).toBe("enrol");
    expect(gateOf(ready({ required: false, totp: "none", locked: true }), true)).toBe("pass");
    expect(gateOf(ready({ locked: true }), true)).toBe("locked");
    expect(gateOf(ready({}), true)).toBe("code");
    expect(gateOf(ready({ confirmed: true }), true)).toBe("pass");
    for (const kind of ["absent", "signedOut"] as const) expect(gateOf({ kind }, true), kind).toBe("pass");
  });
});

describe("failureOf", () => {
  it("reads each refusal of the contract", () => {
    expect(failureOf({ status: 422, code: "code_refused" })).toBe("refused");
    expect(failureOf({ status: 422, code: "invalid_input" })).toBe("invalid");
    expect(failureOf({ status: 429, code: "too_many_attempts" })).toBe("tooMany");
    expect(failureOf({ status: 401, code: "unauthorized" })).toBe("signedOut");
    expect(failureOf({ status: 403, code: "forbidden" })).toBe("forbidden");
    expect(failureOf({ status: 403, code: "origin_mismatch" })).toBe("unavailable");
    expect(failureOf({ status: 503, code: "unavailable" })).toBe("unavailable");
    expect(failureOf({ status: 0, code: "client_rejected" })).toBe("invalid");
    expect(failureOf({ status: 0, code: "unexpected" })).toBe("unavailable");
  });
});

type Sent = { method: string; path: string; body: string | undefined };
function fakeServer(answers: Record<string, { status: number; body?: unknown }>) {
  const sent: Sent[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    sent.push({ method: init?.method ?? "GET", path: url.pathname, body: init?.body as string | undefined });
    const answer = answers[`${init?.method ?? "GET"} ${url.pathname}`];
    if (answer === undefined) return new Response(JSON.stringify({ code: "not_found" }), { status: 404, headers: { "content-type": "application/json" } });
    return answer.body === undefined
      ? new Response(null, { status: answer.status })
      : new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "content-type": "application/json" } });
  };
  return { port: secondFactorPort(createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl })), sent };
}

describe("secondFactorPort", () => {
  it("is built during a render on the server (no location) without touching the client", () => {
    expect(globalThis.location).toBeUndefined();
    expect(() => secondFactorPort()).not.toThrow();
  });
  it("reads the state, and a server without the route as absent", async () => {
    const { port } = fakeServer({ "GET /api/v1/auth/second-factor": { status: 200, body: STATE } });
    expect(await port.read()).toEqual({ kind: "ready", state: STATE });
    expect(await fakeServer({}).port.read()).toEqual({ kind: "absent" });
    expect(await fakeServer({ "GET /api/v1/auth/second-factor": { status: 401, body: { error: "unauthorized" } } }).port.read()).toEqual({ kind: "signedOut" });
  });
  it("treats an answer outside the contract as unavailable, not as a state", async () => {
    const { port } = fakeServer({ "GET /api/v1/auth/second-factor": { status: 200, body: { ...STATE, confirmed: "yes" } } });
    expect(await port.read()).toEqual({ kind: "unavailable" });
  });
  it("turns a transport that throws into unavailable", async () => {
    const port = secondFactorPort(createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl: async () => { throw new TypeError("offline"); } }));
    expect(await port.read()).toEqual({ kind: "unavailable" });
    expect(await port.verify("123456")).toEqual({ kind: "failed", reason: "unavailable" });
  });
  it("sends the code to verify and to recover, and reads 204 as confirmed", async () => {
    const { port, sent } = fakeServer({ "POST /api/v1/auth/totp/verify": { status: 204 }, "POST /api/v1/auth/totp/recovery": { status: 204 } });
    expect(await port.verify("123456")).toEqual({ kind: "confirmed" });
    expect(await port.recover("ABCD-EFGH-IJKL-MNOP")).toEqual({ kind: "confirmed" });
    expect(sent.map((s) => [s.path, JSON.parse(s.body!)])).toEqual([
      ["/api/v1/auth/totp/verify", { code: "123456" }],
      ["/api/v1/auth/totp/recovery", { code: "ABCD-EFGH-IJKL-MNOP" }],
    ]);
  });
  it("reads a refused and a locked code", async () => {
    const refused = fakeServer({ "POST /api/v1/auth/totp/verify": { status: 422, body: { error: "code_refused" } } });
    expect(await refused.port.verify("000000")).toEqual({ kind: "failed", reason: "refused" });
    const locked = fakeServer({ "POST /api/v1/auth/totp/verify": { status: 429, body: { error: "too_many_attempts" } } });
    expect(await locked.port.verify("000000")).toEqual({ kind: "failed", reason: "tooMany" });
  });
  it("does not send a code the contract refuses", async () => {
    const { port, sent } = fakeServer({ "POST /api/v1/auth/totp/verify": { status: 204 } });
    expect(await port.verify("12345")).toEqual({ kind: "failed", reason: "invalid" });
    expect(sent).toEqual([]);
  });
  it("starts and confirms an enrolment, and gives the ten codes", async () => {
    const secret = "A".repeat(32);
    const otpauthUri = `otpauth://totp/Ductura?secret=${secret}&issuer=Ductura`;
    const { port, sent } = fakeServer({
      "POST /api/v1/auth/totp/enrolment": { status: 200, body: { secret, otpauthUri } },
      "POST /api/v1/auth/totp/enrolment/confirm": { status: 200, body: { recoveryCodes: CODES } },
      "POST /api/v1/auth/totp/recovery-codes": { status: 200, body: { recoveryCodes: CODES } },
    });
    expect(await port.enrol()).toEqual({ kind: "started", secret, otpauthUri });
    expect(await port.confirmEnrolment("654321")).toEqual({ kind: "codes", codes: CODES });
    expect(await port.newRecoveryCodes()).toEqual({ kind: "codes", codes: CODES });
    expect(sent.map((s) => s.body)).toEqual(["{}", '{"code":"654321"}', "{}"]);
  });
  it("refuses nine codes where the contract gives ten", async () => {
    const { port } = fakeServer({ "POST /api/v1/auth/totp/recovery-codes": { status: 200, body: { recoveryCodes: CODES.slice(1) } } });
    expect(await port.newRecoveryCodes()).toEqual({ kind: "failed", reason: "unavailable" });
  });
});
