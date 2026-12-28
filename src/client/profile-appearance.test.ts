import { expect, it, vi } from "vitest";
import { createApi } from "./api";

const none = { params: undefined, query: undefined, body: undefined };
const data = JSON.stringify({ version: 1, title: "Test čitljivosti" });
const baseUrl = "https://ductura.example.invalid";
function client(status: number, reply: object) {
  const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(reply, { status }));
  return { api: createApi({ baseUrl, fetchImpl }), fetchImpl };
}

it("reads the current session's empty appearance and writes exactly the revision and data", async () => {
  const empty = { revision: 0, data: "" };
  const get = client(200, empty);
  expect(await get.api("profile.appearance.get", none)).toMatchObject({ ok: true, body: empty });
  const put = client(200, { revision: 1, data });
  const saved = await put.api("profile.appearance.put", { ...none, body: { revision: 0, data } });
  expect(saved).toMatchObject({ ok: true, body: { revision: 1, data } });
  for (const [request, method] of [[get, "GET"], [put, "PUT"]] as const) {
    const [url, init] = request.fetchImpl.mock.calls[0]!;
    expect(String(url)).toBe(baseUrl + "/api/v1/profile/appearance");
    expect(init?.method).toBe(method);
    if (method === "PUT") {
      expect(JSON.parse(String(init?.body))).toEqual({ revision: 0, data });
      expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
    } else expect(init?.body).toBeUndefined();
  }
});

it("rejects foreign account selectors, malformed data and out-of-range revisions before sending", async () => {
  const { api, fetchImpl } = client(200, {});
  for (const body of [
    { revision: 0, data, owner: "other" }, { revision: 0, data: "" }, { revision: 0, data: "[]" },
    { revision: 0, data: '{"version":2}' }, { revision: 0, data: JSON.stringify({ version: 1, x: "č".repeat(262144) }) },
    { revision: -1, data }, { revision: 1.5, data }, { revision: 2147483647, data },
  ]) {
    expect(await api("profile.appearance.put", { ...none, body })).toMatchObject({ ok: false, code: "client_rejected" });
  }
  expect(fetchImpl).not.toHaveBeenCalled();
});

it("surfaces stale writes and refuses an answer outside the closed contract", async () => {
  const { api } = client(409, { code: "conflict" });
  expect(await api("profile.appearance.put", { ...none, body: { revision: 0, data } }))
    .toMatchObject({ ok: false, code: "conflict", status: 409 });
  const bad = client(200, { revision: 1, data, owner: "other" });
  expect(await bad.api("profile.appearance.get", none)).toMatchObject({ ok: false, code: "unexpected" });
});
