import { createApi } from "@/client/api";
import { describe, expect, it, vi } from "vitest";
import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { readCourseRules, saveCourseRules } from "./client";
import { bodyOf, emptyDraft } from "./model";

const COURSE = "00000000-0000-4000-8000-0000000000c1";
const vector = (route: string, name: string) => vectors.find((v) => v.route === route && v.name === name)!;
const transport = (status: number, body: unknown) => {
  const fetchImpl = vi.fn<typeof fetch>(async () => Response.json(body, { status }));
  return { fetchImpl, api: createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl }) };
};
const error = (code: string, status: number) => ({ error: code, code, messageKey: "errors." + code, status, requestId: "req" });

describe("course rules port", () => {
  it("reads the rules of the course from the path", async () => {
    const reply = vector("teacher.course-passing-rules.get", "rules").response.body;
    const { api, fetchImpl } = transport(200, reply);
    const read = await readCourseRules(COURSE, api);
    expect(read.kind).toBe("ready");
    expect(new URL(String(fetchImpl.mock.calls[0]?.[0])).pathname).toBe("/api/v1/teacher/courses/" + COURSE + "/passing-rules");
    const none = transport(200, vector("teacher.course-passing-rules.get", "no-rules").response.body);
    expect(await readCourseRules(COURSE, none.api)).toEqual({ kind: "ready", rules: null });
  });

  it.each([[401, "unauthorized", "signedOut"], [403, "forbidden", "forbidden"], [404, "not_found", "missing"], [503, "unavailable", "unavailable"]] as const)(
    "reads a %i as %s", async (status, code, kind) => {
      expect(await readCourseRules(COURSE, transport(status, error(code, status)).api)).toEqual({ kind });
    });

  it("a read that throws is unavailable", async () => {
    const api = createApi({ baseUrl: "https://ductura.example.invalid", fetchImpl: async () => { throw new Error("offline"); } });
    expect(await readCourseRules(COURSE, api)).toEqual({ kind: "unavailable" });
  });

  it("puts the body and tells a 422 and a 403 apart", async () => {
    const ok = transport(200, vector("teacher.course-passing-rules.put", "remove-rules").response.body);
    expect(await saveCourseRules(COURSE, bodyOf(emptyDraft()), ok.api)).toEqual({ kind: "saved", rules: null });
    const init = ok.fetchImpl.mock.calls[0]?.[1];
    expect(init?.method).toBe("PUT");
    expect(JSON.parse(String(init?.body))).toEqual(bodyOf(emptyDraft()));
    expect(await saveCourseRules(COURSE, bodyOf(emptyDraft()), transport(422, error("invalid_input", 422)).api)).toEqual({ kind: "invalid" });
    expect(await saveCourseRules(COURSE, bodyOf(emptyDraft()), transport(403, error("forbidden", 403)).api)).toEqual({ kind: "forbidden" });
    expect(await saveCourseRules(COURSE, bodyOf(emptyDraft()), transport(404, error("not_found", 404)).api)).toEqual({ kind: "missing" });
    expect(await saveCourseRules(COURSE, bodyOf(emptyDraft()), transport(503, error("unavailable", 503)).api)).toEqual({ kind: "unconfirmed" });
  });
});
