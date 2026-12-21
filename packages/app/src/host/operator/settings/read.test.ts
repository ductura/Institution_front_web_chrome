import { describe, expect, it } from "vitest";

import { answerOf, APP_ADMIN, CATALOGUE, INSTITUTION, json, NETWORK, OWN, SAVED } from "./fixtures";
import { readSettings, saveSetting } from "./read";

const baseUrl = "https://ductura.example.invalid";

/** Answers by path and level; records what was asked and sent. */
function server(answers: Record<string, () => Response>) {
  const seen: { method: string; url: string; body: unknown }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    const level = url.searchParams.get("level");
    const id = `${init?.method ?? "GET"} ${url.pathname}${level ? `?${level}` : ""}`;
    seen.push({ method: init?.method ?? "GET", url: `${url.pathname}${url.search}`, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
    return (answers[id] ?? (() => new Response(null, { status: 500 })))();
  };
  return { fetchImpl, seen };
}

const ALL = {
  "GET /api/v1/settings/catalogue": () => json(CATALOGUE()),
  "GET /api/v1/settings/values?personal": () => json(OWN()),
  "GET /api/v1/settings/values?network_security": () => json(NETWORK()),
  "GET /api/v1/app-admin": () => json(APP_ADMIN()),
};

describe("MI-POSTAVKE: reading the settings", () => {
  it("reads the catalogue and exactly the personal and the network and security level, and asks who may write it", async () => {
    const { fetchImpl, seen } = server(ALL);
    const read = await readSettings({ baseUrl, fetchImpl });
    expect(read.kind).toBe("ready");
    expect(seen.map((s) => s.url).sort()).toEqual(["/api/v1/app-admin", "/api/v1/settings/catalogue", "/api/v1/settings/values?level=network_security", "/api/v1/settings/values?level=personal"]);
    if (read.kind !== "ready") return;
    expect(read.data.own).toEqual({ kind: "ready", data: OWN() });
    expect(read.data.network).toEqual({ kind: "ready", data: NETWORK() });
    expect(read.data.institution).toBeNull();
    expect(read.data.networkWrite).toBe("yes");
  });

  it("asks for the institution's level only when told to, and shows its refusal on its own", async () => {
    const id = "GET /api/v1/settings/values?institution";
    const ready = await readSettings({ baseUrl, fetchImpl: server({ ...ALL, [id]: () => json(INSTITUTION()) }).fetchImpl }, true);
    expect(ready.kind === "ready" && ready.data.institution).toEqual({ kind: "ready", data: INSTITUTION() });
    const refused = await readSettings({ baseUrl, fetchImpl: server({ ...ALL, [id]: () => answerOf("settings.values.get", "other-course") }).fetchImpl }, true);
    expect(refused.kind === "ready" && refused.data.institution).toEqual({ kind: "denied" });
    expect(refused.kind === "ready" && refused.data.network.kind).toBe("ready");
  });

  it("lets only the application administrator with the right write the network level (ARH-S5)", async () => {
    const without = { ...(APP_ADMIN() as object), rights: [{ action: "change_system_settings", scope: "all" }] };
    const cases: [() => Response, string][] = [
      [() => json(without), "no"], [() => answerOf("app-admin.me.get", "forbidden"), "no"],
      [() => answerOf("app-admin.me.get", "unavailable"), "unknown"], [() => json({ kind: "app_admin" }), "unknown"],
    ];
    for (const [answer, write] of cases) {
      const read = await readSettings({ baseUrl, fetchImpl: server({ ...ALL, "GET /api/v1/app-admin": answer }).fetchImpl });
      expect(read.kind === "ready" && read.data.networkWrite).toBe(write);
    }
  });

  it("shows a level the server answers 404 for as refused, and the other level still", async () => {
    const { fetchImpl } = server({ ...ALL, "GET /api/v1/settings/values?network_security": () => answerOf("settings.values.get", "other-course") });
    const read = await readSettings({ baseUrl, fetchImpl });
    expect(read.kind === "ready" && read.data.network).toEqual({ kind: "denied" });
    expect(read.kind === "ready" && read.data.own.kind).toBe("ready");
  });

  it("never turns a 503 of a level into an empty level", async () => {
    const { fetchImpl } = server({ ...ALL, "GET /api/v1/settings/values?personal": () => answerOf("settings.values.get", "unavailable") });
    const read = await readSettings({ baseUrl, fetchImpl });
    expect(read.kind === "ready" && read.data.own).toEqual({ kind: "unavailable" });
  });

  it("is unavailable without the catalogue, after a 401 and after a body outside the contract", async () => {
    for (const catalogue of [() => answerOf("settings.catalogue.get", "unavailable"), () => answerOf("settings.catalogue.get", "signed-out"), () => json({ keys: "x" })]) {
      const { fetchImpl } = server({ ...ALL, "GET /api/v1/settings/catalogue": catalogue });
      expect(await readSettings({ baseUrl, fetchImpl })).toEqual({ kind: "unavailable" });
    }
  });

  it("does not take another level's answer as the asked one", async () => {
    const { fetchImpl } = server({ ...ALL, "GET /api/v1/settings/values?network_security": () => json(OWN()) });
    const read = await readSettings({ baseUrl, fetchImpl });
    expect(read.kind === "ready" && read.data.network).toEqual({ kind: "unavailable" });
  });

  it("is unavailable when the transport throws", async () => {
    const fetchImpl: typeof fetch = async () => { throw new TypeError("offline"); };
    expect(await readSettings({ baseUrl, fetchImpl })).toEqual({ kind: "unavailable" });
  });
});

describe("MI-POSTAVKE: saving one key", () => {
  const PUT = "PUT /api/v1/settings/values";

  it("sends the level, the key, the value and the row's own bound unchanged", async () => {
    const { fetchImpl, seen } = server({ [PUT]: () => json(SAVED()) });
    expect(await saveSetting("network_security", "network.session_idle_minutes", 60, { min: 30, max: 90 }, { baseUrl, fetchImpl })).toEqual({ kind: "saved", changed: true });
    expect(seen[0]?.body).toEqual({ level: "network_security", course: null, key: "network.session_idle_minutes", value: 60, locked: false, min: 30, max: 90 });
  });

  it("removes the row with no value and no bound", async () => {
    const { fetchImpl, seen } = server({ [PUT]: () => answerOf("settings.values.put", "removed") });
    await saveSetting("personal", "display.reduced_motion", null, null, { baseUrl, fetchImpl });
    expect(seen[0]?.body).toEqual({ level: "personal", course: null, key: "display.reduced_motion", value: null, locked: false, min: null, max: null });
  });

  it("keeps a lock as a lock", async () => {
    const { fetchImpl, seen } = server({ [PUT]: () => json(SAVED()) });
    await saveSetting("network_security", "network.rate_limit_login_per_ip", 40, { locked: true }, { baseUrl, fetchImpl });
    expect(seen[0]?.body).toMatchObject({ locked: true, min: null, max: null });
  });

  it("names each refusal of the server and never reports a refusal as saved", async () => {
    const cases: [string, string][] = [["not-callers-level", "denied"], ["bound-crossed", "bound"], ["unknown-key", "invalid"], ["unavailable", "unconfirmed"], ["origin-mismatch", "unavailable"], ["unauthorized", "unavailable"]];
    for (const [name, kind] of cases) {
      const { fetchImpl } = server({ [PUT]: () => answerOf("settings.values.put", name) });
      expect(await saveSetting("network_security", "network.session_idle_minutes", 60, null, { baseUrl, fetchImpl }), name).toEqual({ kind });
    }
  });

  it("is unconfirmed when the answer is lost or cannot be read: the server may have saved it", async () => {
    const lost: typeof fetch = async () => { throw new TypeError("offline"); };
    const odd = server({ [PUT]: () => json({ odd: true }) }).fetchImpl;
    for (const fetchImpl of [lost, odd]) {
      expect(await saveSetting("personal", "display.reduced_motion", true, null, { baseUrl, fetchImpl })).toEqual({ kind: "unconfirmed" });
    }
  });
});
