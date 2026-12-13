import { describe, expect, it } from "vitest";

import { answerOf, bodyOf, json } from "../app-switch/fixtures";
import { grantPermission, readPermissions, revokePermission } from "./read";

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

const READ = "ops.infrastructure-permissions.get";
const GRANT = "ops.infrastructure-permissions.post";
const REVOKE = "ops.infrastructure-revocations.post";
const USER = "00000000-0000-4000-8000-00000000c0e1";

describe("OPER-INFRA-DODJELA: the read of the grants (ops.infrastructure-permissions.get)", () => {
  it("reads the grants and the log from the operator's route", async () => {
    const { seen, options } = transport(() => answerOf(READ, "list"));
    const read = await readPermissions(options);
    expect(seen).toEqual([{ method: "GET", path: "/api/v1/ops/infrastructure-permissions", body: undefined }]);
    expect(read).toEqual({ kind: "ready", data: bodyOf(READ, "list") });
  });

  it("reads an empty list as ready and empty, a refusal as refused, anything else as unavailable", async () => {
    expect(await readPermissions(transport(() => answerOf(READ, "empty")).options)).toEqual({ kind: "ready", data: { permission: "infrastructure", grants: [], events: [], truncated: false } });
    expect(await readPermissions(transport(() => answerOf(READ, "forbidden")).options)).toEqual({ kind: "forbidden" });
    expect(await readPermissions(transport(() => answerOf(READ, "unauthenticated")).options)).toEqual({ kind: "forbidden" });
    expect(await readPermissions(transport(() => answerOf(READ, "unavailable")).options)).toEqual({ kind: "unavailable" });
    // Not the contract's answer (a role instead of the permission) is never drawn as a list.
    expect(await readPermissions(transport(() => json({ permission: "admin", grants: [], events: [], truncated: false })).options)).toEqual({ kind: "unavailable" });
    expect(await readPermissions(transport(() => Promise.reject(new TypeError("offline"))).options)).toEqual({ kind: "unavailable" });
  });
});

describe("OPER-INFRA-DODJELA: grant and revoke (ops.infrastructure-permissions.post, ops.infrastructure-revocations.post)", () => {
  it("sends exactly {userId} to each route and confirms the change for that account", async () => {
    const granted = transport(() => answerOf(GRANT, "granted"));
    expect(await grantPermission(USER, granted.options)).toEqual({ kind: "confirmed", change: "grant", userId: USER, changed: true });
    expect(granted.seen).toEqual([{ method: "POST", path: "/api/v1/ops/infrastructure-permissions", body: { userId: USER } }]);
    const revoked = transport(() => answerOf(REVOKE, "revoked"));
    expect(await revokePermission(USER, revoked.options)).toEqual({ kind: "confirmed", change: "revoke", userId: USER, changed: true });
    expect(revoked.seen).toEqual([{ method: "POST", path: "/api/v1/ops/infrastructure-permissions/revocations", body: { userId: USER } }]);
  });

  it("keeps the server's \"already so\": a grant already in force and a revocation with no grant are confirmed unchanged", async () => {
    expect(await grantPermission(USER, transport(() => answerOf(GRANT, "already-granted")).options)).toEqual({ kind: "confirmed", change: "grant", userId: USER, changed: false });
    const other = "00000000-0000-4000-8000-00000000c0a1";
    expect(await revokePermission(other, transport(() => answerOf(REVOKE, "none-in-force")).options)).toEqual({ kind: "confirmed", change: "revoke", userId: other, changed: false });
  });

  it("never confirms an answer about another account", async () => {
    const other = "00000000-0000-4000-8000-00000000c0a1";
    expect(await grantPermission(other, transport(() => answerOf(GRANT, "granted")).options)).toEqual({ kind: "unconfirmed" });
    expect(await revokePermission(other, transport(() => answerOf(REVOKE, "revoked")).options)).toEqual({ kind: "unconfirmed" });
  });

  it("names each refusal; the origin guard, an unknown answer and no answer are unconfirmed, never done", async () => {
    for (const [route, call] of [[GRANT, grantPermission], [REVOKE, revokePermission]] as const) {
      expect(await call(USER, transport(() => answerOf(route, "forbidden")).options)).toEqual({ kind: "refused", reason: "forbidden" });
      expect(await call(USER, transport(() => answerOf(route, "unknown-account")).options)).toEqual({ kind: "refused", reason: "notFound" });
      expect(await call(USER, transport(() => answerOf(route, "not-a-uuid")).options)).toEqual({ kind: "refused", reason: "invalid" });
      expect(await call(USER, transport(() => answerOf(route, "unavailable")).options)).toEqual({ kind: "refused", reason: "unavailable" });
      expect(await call(USER, transport(() => answerOf(route, "origin-mismatch")).options)).toEqual({ kind: "unconfirmed" });
      expect(await call(USER, transport(() => answerOf(route, "unauthenticated")).options)).toEqual({ kind: "unconfirmed" });
      expect(await call(USER, transport(() => json({ changed: true })).options)).toEqual({ kind: "unconfirmed" });
      expect(await call(USER, transport(() => Promise.reject(new TypeError("offline"))).options)).toEqual({ kind: "unconfirmed" });
    }
    expect(await grantPermission(USER, transport(() => answerOf(GRANT, "not-eligible")).options)).toEqual({ kind: "refused", reason: "notEligible" });
  });
});
