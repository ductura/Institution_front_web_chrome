import { createApi } from "@/client/api";
import { describe, expect, it, vi } from "vitest";
import { copyCourseAssignments } from "./client";

const SOURCE = "00000000-0000-4000-8000-0000000000b1";
const DRAFT = {
  requestKey: "00000000-0000-4000-8000-000000220001",
  targetCourseId: "00000000-0000-4000-8000-0000000000b2",
  shiftDays: 364,
};

describe("course transfer port", () => {
  it("sends the source in the path and the stable key with the target and shift", async () => {
    const copies = [{ sourceId: "00000000-0000-4000-8000-0000000000a1", id: "00000000-0000-4000-8000-000000220011" }];
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ copies }, { status: 201 }));
    const transport = createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl });
    expect(await copyCourseAssignments(SOURCE, DRAFT, transport)).toEqual({ kind: "copied", copies });
    const [url, init] = fetchImpl.mock.calls[0]!;
    expect(new URL(String(url)).pathname).toBe("/api/v1/teacher/courses/" + SOURCE + "/assignments-copy");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(DRAFT);
  });

  it.each([
    [401, "unauthorized", "signedOut"], [404, "not_found", "missing"], [409, "conflict", "conflict"],
    [422, "invalid_input", "invalid"], [503, "unavailable", "unconfirmed"],
  ])("maps %i to %s", async (status, code, kind) => {
    const transport = createApi({
      baseUrl: "https://ductura.example.invalid",
      fetchImpl: async () => Response.json({ error: code, code, messageKey: "errors.notFound", status, requestId: "req" }, { status }),
    });
    expect(await copyCourseAssignments(SOURCE, DRAFT, transport)).toEqual({ kind });
  });
});
