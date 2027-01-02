// ED-FAK-02: the writable styles, submission history and institution catalogue move together.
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

  it.each(["work.citation-style.put", "institution.work-template-second.put"] as const)("sends only known styles on %s", async id => {
    const { request } = example(id);
    expect(acceptedByExtract(id, request)).toBe(true);
    const fetchImpl = vi.fn(async () => Response.json({}));
    const api = createApi({ baseUrl, fetchImpl });
    for (const style of ["mla", "not-a-style", "__proto__"]) {
      const field = id === "work.citation-style.put" ? "style" : "citationStyle";
      const changed = { ...request, body: { ...request.body, [field]: style } } as Input<typeof id>;
      expect(acceptedByExtract(id, changed)).toBe(false);
      expect(await api(id, changed)).toEqual({ ok: false, status: 0, code: "client_rejected" });
    }
    expect(fetchImpl).not.toHaveBeenCalled();
    const catalogue = vectors.find(v => v.route === "settings.catalogue.get" && v.name === "catalogue")!.response.body as { keys: { key: string; values: string[] }[] };
    const ids = catalogue.keys.find(k => k.key === "citation.style")!.values;
    expect(ids).toEqual(["fpzg", "apa", "chicago", "ieee", "vancouver", "harvard", "iso690", "fusnote"]);
    for (const style of [...ids, null]) {
      const field = id === "work.citation-style.put" ? "style" : "citationStyle";
      const changed = { ...request, body: { ...request.body, [field]: style } } as Input<typeof id>;
      expect(acceptedByExtract(id, changed)).toBe(true);
      const response = id === "work.citation-style.put" ? { id: null, family: style, confirmed: false }
        : { ...example(id).response.body as object, citationStyle: style };
      const transport = vi.fn<typeof fetch>(async () => Response.json(response));
      const send = createApi({ baseUrl, fetchImpl: transport });
      expect(await send(id, changed)).toMatchObject({ ok: true, status: 200, body: response });
      expect(transport).toHaveBeenCalledOnce();
      expect(transport.mock.calls[0]![1]?.method).toBe("PUT");
      expect(JSON.parse(String(transport.mock.calls[0]![1]?.body))).toEqual(changed.body);
    }
  });
});
