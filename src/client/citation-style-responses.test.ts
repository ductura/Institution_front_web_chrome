// ED-FAK-02: the old client must read both new styles before either can be sent.
import { describe, expect, it, vi } from "vitest";

import { acceptedByExtract, createApi, type Input } from "./api";
import vectors from "./migration-contract-vectors.generated.json";

const routes = [
  "student.text-check-config.get",
  "institution.work-template-second.get",
  "institution.work-template-second.put",
  "student.assignment-format-rules-third.get",
  "teacher.work-citation-style-second.get",
  "student.assignment-submission-citation-styles.get",
  "teacher.work-submission-citation-styles.get",
  "student.assignment-template-second.get",
  "work.citation-style.get",
  "work.citation-style.put",
] as const;
type Route = typeof routes[number];
type Vector = { route: Route; request: Input<Route>; response: { status: number; body: unknown } };
const example = (id: Route) => (vectors as unknown as Vector[])
  .find(v => v.route === id && v.response.status === 200)!;
const baseUrl = "https://demo.invalid";

describe("citation styles on the receive side", () => {
  it.each(routes)("reads both styles, keeps old answers and refuses unknown styles on %s", async id => {
    const { request, response } = example(id);
    for (const style of [undefined, "harvard", "iso690", "not-a-style"]) {
      // The template's current version and its history, and each individual submission, are distinct fields.
      const body = JSON.parse(JSON.stringify(response.body, (key, value: unknown) =>
        style && (key === "citationStyle" || key === "family") ? style : value));
      const api = createApi({ baseUrl, fetchImpl: async () => Response.json(body) });
      const result = await api(id, request);
      if (style === "not-a-style") expect(result).toMatchObject({ ok: false, code: "unexpected" });
      else expect(result).toMatchObject({ ok: true, status: 200, body });
    }
  });

  it.each(["work.citation-style.put", "institution.work-template-second.put"] as const)("keeps %s closed before sending", async id => {
    const { request } = example(id);
    expect(acceptedByExtract(id, request)).toBe(true);
    const fetchImpl = vi.fn(async () => Response.json({}));
    const api = createApi({ baseUrl, fetchImpl });
    for (const style of ["harvard", "iso690", "not-a-style"]) {
      const field = id === "work.citation-style.put" ? "style" : "citationStyle";
      const changed = { ...request, body: { ...request.body, [field]: style } } as Input<typeof id>;
      expect(acceptedByExtract(id, changed)).toBe(false);
      expect(await api(id, changed)).toEqual({ ok: false, status: 0, code: "client_rejected" });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
