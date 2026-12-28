import { expect, it, vi } from "vitest";
import { createApi } from "./api";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };
import { readWorkRetention } from "./work-retention";

const baseUrl = "https://ductura.example.invalid";
for (const vector of vectors.filter(v => v.route === "work.retention.get")) {
  it("reads only the rule for the requested work: " + vector.name, async () => {
    const { status, body } = vector.response;
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(body, { status }));
    const result = await readWorkRetention("work/1", createApi({ baseUrl, fetchImpl }));
    expect(fetchImpl).toHaveBeenCalledExactlyOnceWith(
      new URL(baseUrl + "/api/v1/works/work%2F1/retention"), expect.objectContaining({ method: "GET" }),
    );
    expect(result).toEqual(status === 200 ? (body as { retention: unknown }).retention : null);
  });
}

it("does not infer a rule from an old server, a network failure or a malformed response", async () => {
  const valid = { state: "bound", kind: "years", years: 5, starts: "created", listName: "Popis", listMark: null };
  for (const fetchImpl of [
    async () => new Response("Not found", { status: 404 }),
    async () => { throw new Error("offline"); },
    async () => Response.json({ deletionByRule: true, retention: valid }),
    async () => Response.json({ deletionByRule: false, retention: { ...valid, years: 0 } }),
    async () => Response.json({ deletionByRule: false, retention: { ...valid, starts: "submitted" } }),
    async () => Response.json({ deletionByRule: false, retention: { ...valid, expires: "2030-01-01" } }),
  ]) expect(await readWorkRetention("work", createApi({ baseUrl, fetchImpl }))).toBeNull();
});
