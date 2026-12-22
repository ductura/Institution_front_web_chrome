// ARH-W1: the reason of a 403 reaches the caller, and a missing second factor is announced to the shell.
import { describe, expect, it, vi } from "vitest";
import openapi from "@ductura/contracts/openapi/v1.json" with { type: "json" };
import { createApi, type ApiOperationId } from "./api";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };
import { onSecondFactorAsked } from "./second-factor-signal";

const NONE = { params: undefined, query: undefined, body: undefined } as const;
const PACKAGE_ROUTE = "profile.me.get";
// Not in the package, so its answer is read by callMigrationRoute and not by the package's client.
const EXTRACT_ROUTE = "profile.isvu-sync.get";

async function answered(id: ApiOperationId, status: number, body: unknown) {
  const heard = vi.fn();
  const stop = onSecondFactorAsked(heard);
  const fetchImpl = async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const result = await createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl })(id, NONE as never);
  stop();
  return { result, heard: heard.mock.calls.length };
}

describe("the reason of a 403", () => {
  it("is tested on one route of the package and one outside it", () => {
    const inPackage = JSON.stringify(openapi);
    expect([PACKAGE_ROUTE, EXTRACT_ROUTE].map((id) => inPackage.includes(`"operationId":"${id}"`))).toEqual([true, false]);
  });
  for (const id of [PACKAGE_ROUTE, EXTRACT_ROUTE] as const) {
    it(`${id}: keeps it next to the code and announces a missing second factor once`, async () => {
      for (const reason of ["second_factor_required", "second_factor_enrolment_required"]) {
        expect(await answered(id, 403, { code: "forbidden", reason })).toEqual({ result: { ok: false, status: 403, code: "forbidden", reason }, heard: 1 });
      }
    });
    it(`${id}: keeps another reason and announces nothing`, async () => {
      expect(await answered(id, 403, { code: "forbidden", reason: "mentorship_not_eligible" }))
        .toEqual({ result: { ok: false, status: 403, code: "forbidden", reason: "mentorship_not_eligible" }, heard: 0 });
    });
    it(`${id}: has no reason key when the server sent none, or none that is text`, async () => {
      for (const body of [{ code: "forbidden" }, { code: "forbidden", reason: 7 }, { code: "forbidden", reason: null }]) {
        const { result, heard } = await answered(id, 403, body);
        expect(Object.keys(result), JSON.stringify(body)).not.toContain("reason");
        expect(heard).toBe(0);
      }
    });
    it(`${id}: reads no reason from another status or a body that is not JSON`, async () => {
      for (const [status, body] of [[401, { code: "unauthorized", reason: "second_factor_required" }], [503, { code: "unavailable", reason: "second_factor_required" }], [403, "<html>"]] as const) {
        const { result, heard } = await answered(id, status, body);
        expect(Object.keys(result), String(status)).not.toContain("reason");
        expect(heard).toBe(0);
      }
    });
  }
  it("announces only reasons the server's vectors know, so a renamed reason is noticed here", () => {
    const sent = new Set(JSON.stringify(vectors).match(/"reason":"second_factor_[a-z_]+"/g));
    expect([...sent].sort()).toEqual(['"reason":"second_factor_enrolment_required"', '"reason":"second_factor_required"']);
  });
  it("stops telling a listener that left", async () => {
    const heard = vi.fn();
    onSecondFactorAsked(heard)();
    await answered(PACKAGE_ROUTE, 403, { code: "forbidden", reason: "second_factor_required" });
    expect(heard).not.toHaveBeenCalled();
  });
});
