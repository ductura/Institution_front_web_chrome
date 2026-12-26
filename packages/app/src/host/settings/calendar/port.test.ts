import { expect, it } from "vitest";

import { calendarFeedPort, feedStateOf } from "./port";

const BASE = "https://ustanova.test";
const AT = "2026-12-01T10:00:00.000Z";
const PATH = `/api/v1/public/calendar/${"a".repeat(43)}`;

function port(status: number, body: unknown) {
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push(`${init?.method} ${new URL(String(input)).pathname}`);
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  };
  return { calls, port: calendarFeedPort({ baseUrl: BASE, fetchImpl }) };
}

it("reads, creates and revokes over the declared routes", async () => {
  const read = port(200, { active: false, createdAt: null });
  expect(await read.port.read()).toEqual({ kind: "ready", state: { active: false, createdAt: null } });
  const made = port(200, { active: true, createdAt: AT, path: PATH });
  expect(await made.port.create()).toEqual({ kind: "created", createdAt: AT, url: BASE + PATH });
  const gone = port(200, { active: false, createdAt: null });
  expect(await gone.port.revoke()).toEqual({ kind: "revoked", state: { active: false, createdAt: null } });
  expect([...read.calls, ...made.calls, ...gone.calls]).toEqual([
    "GET /api/v1/student/calendar-feed",
    "POST /api/v1/student/calendar-feed",
    "DELETE /api/v1/student/calendar-feed",
  ]);
});

it("keeps signed out, denied and unavailable apart", async () => {
  expect(await port(401, { error: { code: "unauthorized" } }).port.read()).toEqual({ kind: "signedOut" });
  expect(await port(403, { error: { code: "forbidden" } }).port.read()).toEqual({ kind: "denied" });
  expect(await port(503, { error: { code: "unavailable" } }).port.read()).toEqual({ kind: "unavailable" });
  expect(await port(401, { error: { code: "unauthorized" } }).port.create()).toEqual({ kind: "signedOut" });
  expect(await port(503, { error: { code: "unavailable" } }).port.revoke()).toEqual({ kind: "failed" });
});

it("never takes an undeclared body as a result", async () => {
  expect(await port(200, {}).port.read()).toEqual({ kind: "unavailable" });
  expect(await port(200, { active: true, createdAt: AT, path: "//drugdje.test/x" }).port.create()).toEqual({ kind: "failed" });
  expect(await port(200, { active: true, createdAt: AT }).port.revoke()).toEqual({ kind: "failed" });
  expect(feedStateOf({ active: true, createdAt: "jučer" })).toBeUndefined();
  expect(feedStateOf({ active: false, createdAt: AT })).toBeUndefined();
});

it("posts the chosen courses to their own route and tells a course that is not the caller's apart", async () => {
  const ids = ["c0000000-0000-4000-8000-000000000001"];
  const made = port(200, { active: true, createdAt: AT, path: PATH });
  expect(await made.port.createForCourses(ids)).toEqual({ kind: "created", createdAt: AT, url: BASE + PATH });
  expect(made.calls).toEqual(["POST /api/v1/student/calendar-feed/courses"]);
  const gone = { error: "not_found", code: "not_found", messageKey: "errors.notFound", status: 404, requestId: "00000000-0000-4000-8000-000000009d0b" };
  expect(await port(404, gone).port.createForCourses(ids)).toEqual({ kind: "notYours" });
  expect(await port(200, {}).port.createForCourses(ids)).toEqual({ kind: "failed" });
});
