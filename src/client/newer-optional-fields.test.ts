// OC-8, OC-133, ED-POB-34, srv#2258, #2275, #2288: a newer server adds optional fields to these answers; the shared client takes
// them, and takes the answer without them as before. The answers are the contract vectors' own, with the field added.
import { describe, expect, it } from "vitest";

import { createApi } from "./api";
import vectors from "./migration-contract-vectors.generated.json" with { type: "json" };

type Vector = { route: string; request: { params?: unknown; query?: unknown; body?: unknown }; response: { status: number; body?: unknown } };
type Row = Record<string, unknown>;

const EXPLAINED = [{ criterionId: "tema", explanation: "Ogledno obrazloženje.", notApplicable: false }];
const CRITERION = { rubricVersion: 1, criterionId: "tema", title: "Tema" };

/** The rows of the answer each field is added to. */
const FIELDS: readonly [string, string, unknown, (body: any) => Row[]][] = [
  ["student.assessment-publication.get", "criterionExplanations", EXPLAINED, (b) => (b.publication ? [b.publication] : [])],
  ["teacher.assessment-publication.post", "criterionExplanations", EXPLAINED, (b) => [b]],
  ["teacher.assessment-publications.post", "criterionExplanations", EXPLAINED, (b) => (b.publications ?? []).map((p: any) => p.publication)],
  ["collaboration.comments.post", "criterion", CRITERION, (b) => b.comments ?? []],
  ["work.comment-drafts.get", "criterion", CRITERION, (b) => b.drafts ?? []],
  ["work.attachments.get", "blurred", true, (b) => [b]],
  ["work.teacher-notes.get", "step", { eventId: `step-note/${"a".repeat(64)}/1/1` }, (b) => b.notes ?? []],
  ["work.imports.review-cited.post", "style", "018f47a0-0000-7000-8000-000000000001", (b) => b.content.nodes.filter((n: Row) => n.type === "paragraph")],
  ["work.imports.review-cited.post", "paragraphStyles", [{ id: "018f47a0-0000-7000-8000-000000000001", name: "Ogledni stil" }], (b) => [b.content]],
  // The vector has no web source, so the row is added to its sources before the field is.
  ["work.imports.review-cited.post", "archiveUrl", "https://web.archive.org/web/2027/https://example.org/", (b) => {
    const web = { id: "018f47a0-0000-4000-8000-000000000002", type: "web", title: "Ogledna stranica", url: "https://example.org/" };
    b.content.sources.push(web);
    return [web];
  }],
];

describe.each(FIELDS)("%s with %s", (route, field, value, rows) => {
  const success = (vectors as unknown as Vector[]).filter((v) => v.route === route && v.response.status < 300 && v.response.body !== undefined);
  const vector = success.find((v) => rows(structuredClone(v.response.body)).length > 0);
  const ask = (body: unknown) => createApi({
    baseUrl: "http://x",
    fetchImpl: async () => new Response(JSON.stringify(body), { status: vector!.response.status, headers: { "content-type": "application/json", "cache-control": "no-store" } }),
  })(route as never, { params: vector!.request.params, query: vector!.request.query ?? {}, body: vector!.request.body } as never) as Promise<{ ok: boolean }>;

  it("is accepted with the field and without it", async () => {
    expect(vector, "a vector with at least one row").toBeDefined();
    const withField = structuredClone(vector!.response.body);
    const without = structuredClone(vector!.response.body);
    for (const row of rows(withField)) row[field] = value;
    for (const row of rows(without)) delete row[field];
    expect(await ask(withField)).toMatchObject({ ok: true });
    expect(await ask(without)).toMatchObject({ ok: true });
  });
});
