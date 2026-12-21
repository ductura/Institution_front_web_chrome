// The session read of the institution front (#2028 c.6993786629 §3.3):
// GET /api/v1/me, the sign-in redirect on 401 and sign-out through
// auth.logout.post. Invented names only.
import { describe, expect, it } from "vitest";
import { accountsOf, goToSignIn, parseSession, readSession, SESSION_PATH, signOut } from "./api";

const BASE = "http://127.0.0.1:1";
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A whole 200 body of the contract. */
const me = (over: object = {}) => ({
  displayName: "Iva Ogledna", institution: { slug: "test", displayName: "Ogledni fakultet" },
  roles: ["student"], journalScope: "a".repeat(64), sessionTag: "b".repeat(64), ...over,
});
const session = (over: object = {}) => ({
  role: "student", roles: ["student"], displayName: "Iva Ogledna", institution: "Ogledni fakultet", institutionSlug: "test", ...over,
});

function answering(response: () => Response, seen: { url?: string; init?: RequestInit } = {}) {
  return {
    baseUrl: BASE,
    fetchImpl: (async (input: URL | RequestInfo, init?: RequestInit) => {
      seen.url = String(input);
      seen.init = init;
      return response();
    }) as typeof fetch,
  };
}

describe("parseSession: the operator and the application administrator (ARH-B2)", () => {
  it("reads both from a server that sends them, beside the roles and without any", () => {
    expect(parseSession({ roles: ["teacher"], operator: true, appAdmin: true })).toMatchObject({ role: "teacher", operator: true, appAdmin: true });
    expect(parseSession({ roles: [], operator: true })).toMatchObject({ role: null, roles: [], operator: true });
  });

  it("leaves both out when the server does not send them or sends anything but its own true", () => {
    const inherited: unknown = Object.create({ operator: true, appAdmin: true });
    for (const body of [{ roles: ["teacher"] }, inherited, ...[false, null, "true", 1, {}, []].map((v) => ({ operator: v, appAdmin: v }))]) {
      const session = parseSession(body);
      expect(session).not.toBeNull();
      expect(session).not.toHaveProperty("operator");
      expect(session).not.toHaveProperty("appAdmin");
    }
  });

  it("never takes either from the list of roles", () => {
    expect(accountsOf(parseSession({ roles: ["operator", "app_admin"] })!)).toEqual([]);
  });

  it("accountsOf adds each kind only for its own field", () => {
    expect(accountsOf({ roles: ["teacher", "network_engineer"] })).toEqual(["teacher", "network_engineer"]);
    expect(accountsOf({ roles: [], operator: true })).toEqual(["operator"]);
    expect(accountsOf({ roles: [], appAdmin: true })).toEqual(["app_admin"]);
    expect(accountsOf({ roles: ["institution_admin"], operator: true, appAdmin: true })).toEqual(["institution_admin", "operator", "app_admin"]);
  });
});

describe("parseSession", () => {
  it("reads role, name and the institution's display name and slug", () => {
    expect(parseSession({ role: "student", displayName: "Iva Ogledna", institution: { slug: "test", displayName: "Ogledni fakultet" } }))
      .toEqual({ role: "student", roles: ["student"], displayName: "Iva Ogledna", institution: "Ogledni fakultet", institutionSlug: "test" });
  });

  it("picks institution_admin, then teacher, then student from roles", () => {
    expect(parseSession({ roles: ["student", "teacher"] })?.role).toBe("teacher");
    expect(parseSession({ roles: ["teacher", "institution_admin", "student"] })?.role).toBe("institution_admin");
    expect(parseSession({ role: "student", roles: ["teacher"] })?.roles).toEqual(["teacher", "student"]);
  });

  it("reads admin as institution_admin and drops unknown roles", () => {
    expect(parseSession({ role: "admin" })?.role).toBe("institution_admin");
    expect(parseSession({ role: "app_admin", roles: ["rector", 7] })).toEqual({ role: null, roles: [], displayName: null, institution: null, institutionSlug: null });
  });

  it("accepts institutionName and ignores unknown fields", () => {
    expect(parseSession({ role: "teacher", institutionName: " Ogledna akademija ", extra: { a: 1 } })?.institution).toBe("Ogledna akademija");
  });

  it("only keeps an own institution slug in the server's slug format", () => {
    for (const slug of [undefined, ".", "../ustanova", " dva", "Dva", "a".repeat(33)]) {
      expect(parseSession({ institution: { slug } })?.institutionSlug).toBeNull();
    }
    expect(parseSession({ institution: Object.create({ slug: "druga" }) })?.institutionSlug).toBeNull();
  });

  it("refuses a body that is not an object, and reads own fields only", () => {
    expect(parseSession(null)).toBeNull();
    expect(parseSession(["student"])).toBeNull();
    expect(parseSession("student")).toBeNull();
    const inherited = Object.create({ role: "institution_admin" }) as object;
    expect(parseSession(inherited)?.role).toBeNull();
  });
});

describe("readSession", () => {
  it("asks the same origin for GET /api/v1/me with the session cookie", async () => {
    const seen: { url?: string; init?: RequestInit } = {};
    const read = await readSession(answering(() => json(200, me()), seen));
    expect(seen.url).toBe(`${BASE}${SESSION_PATH}`);
    expect(seen.init?.method).toBe("GET");
    expect(seen.init?.credentials).toBe("include");
    expect(new Headers(seen.init?.headers).get("accept")).toBe("application/json");
    expect(seen.init?.redirect).toBe("manual");
    expect(read).toEqual({ kind: "signedIn", session: session() });
  });

  it.each([
    ["no role (the unconfirmed screen)", { roles: [] }, { role: null, roles: [] }],
    ["the 1.408.0 flags", { roles: ["teacher"], operator: true, appAdmin: false }, { role: "teacher", roles: ["teacher"], operator: true }],
    ["the operator without a role", { roles: [], operator: true, appAdmin: true }, { role: null, roles: [], operator: true, appAdmin: true }],
    ["the optional unit and mentorship flag", { unit: null, mentorshipEligible: true }, {}],
    ["empty names", { displayName: null, institution: { slug: "test", displayName: null } }, { displayName: null, institution: null }],
  ])("is signed in with %s", async (_name, over, expected) => {
    expect(await readSession(answering(() => json(200, me(over))))).toEqual({ kind: "signedIn", session: session(expected) });
  });

  it.each([
    ["an unknown field", me({ extra: 1 })],
    ["the old single role", { ...me({ roles: undefined }), role: "student" }],
    ["no roles", me({ roles: undefined })],
    ["an unknown role", me({ roles: ["rector"] })],
    ["a flag that is not a boolean", me({ operator: "true" })],
    ["no journal scope", me({ journalScope: undefined })],
    ["a malformed session tag", me({ sessionTag: "kratko" })],
    ["no institution", me({ institution: undefined })],
    ["null", null],
  ])("is unavailable on a 200 outside the contract: %s", async (_name, body) => {
    expect(await readSession(answering(() => json(200, body)))).toEqual({ kind: "unavailable" });
  });

  it("reads 401 and 403 from the status when the body is cut short or cannot be read", async () => {
    const cut = (status: number) => () => new Response("{", { status, headers: { "content-type": "application/json" } });
    const broken = (status: number) => () => new Response(new ReadableStream({ start: (c) => c.error(new TypeError("cut")) }), { status });
    for (const response of [cut, broken]) {
      expect(await readSession(answering(response(401)))).toEqual({ kind: "signedOut" });
      expect(await readSession(answering(response(403)))).toEqual({ kind: "unavailable", noRole: true });
      expect(await readSession(answering(response(200)))).toEqual({ kind: "unavailable" });
    }
  });

  it("is signed out on 401 with or without a body", async () => {
    expect(await readSession(answering(() => json(401, { code: "unauthenticated" })))).toEqual({ kind: "signedOut" });
    expect(await readSession(answering(() => new Response(null, { status: 401 })))).toEqual({ kind: "signedOut" });
  });

  it("is unavailable, marked noRole, on 403: signed in through AAI@EduHr without a role (E-1)", async () => {
    expect(await readSession(answering(() => json(403, {})))).toEqual({ kind: "unavailable", noRole: true });
  });

  it("is unavailable on any other answer, a body that is not JSON, or a broken connection", async () => {
    for (const response of [
      () => json(503, { code: "unavailable" }),
      () => new Response("<html>", { status: 200, headers: { "content-type": "text/html" } }),
      () => new Response("{", { status: 200, headers: { "content-type": "application/json" } }),
      () => json(200, ["student"]),
      () => { throw new TypeError("network"); },
    ]) {
      expect(await readSession(answering(response))).toEqual({ kind: "unavailable" });
    }
  });
});

describe("goToSignIn", () => {
  it("leaves for the contract's login route with the app path as returnTo", () => {
    const went: string[] = [];
    goToSignIn("/aplikacija/student/moji-zadaci", (href) => went.push(href));
    expect(went).toEqual(["/api/v1/auth/login?returnTo=%2Faplikacija%2Fstudent%2Fmoji-zadaci"]);
  });

  it("drops a returnTo the server would refuse", () => {
    const went: string[] = [];
    goToSignIn("//elsewhere.example/x", (href) => went.push(href));
    expect(went).toEqual(["/api/v1/auth/login"]);
  });
});

describe("signOut", () => {
  it("posts auth.logout.post and is true on its 303", async () => {
    const seen: { url?: string; init?: RequestInit } = {};
    expect(await signOut(answering(() => new Response(null, { status: 303, headers: { location: "/" } }), seen))).toBe(true);
    expect(seen.url).toBe(`${BASE}/api/v1/auth/logout`);
    expect(seen.init?.method).toBe("POST");
  });

  it("is false on a refusal or a broken connection", async () => {
    expect(await signOut(answering(() => json(403, { code: "forbidden" })))).toBe(false);
    expect(await signOut(answering(() => { throw new TypeError("network"); }))).toBe(false);
  });
});
