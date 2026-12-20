import { describe, expect, it } from "vitest";

import { appointAdministrator, createInstitution, readInstitutions, setBranding } from "./read";

const baseUrl = "https://ductura.example.invalid";
type Seen = { method: string; path: string; body: unknown };
function stub(answers: Record<string, () => Response>) {
  const seen: Seen[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(String(input), init);
    const path = new URL(request.url).pathname;
    const text = await request.clone().text();
    seen.push({ method: request.method, path, body: text === "" ? undefined : JSON.parse(text) });
    const answer = answers[`${request.method} ${path}`];
    return answer ? answer() : Response.json({ error: "not_found" }, { status: 404 });
  };
  return { seen, options: { baseUrl, fetchImpl } };
}
const institution = { slug: "ogledna", displayName: "Ogledna ustanova", aaiHomeOrg: "ogledna.example.hr", studentSeats: 10, teacherSeats: 2, networkEngineerSeats: 1, institutionAdminSeats: 1, administrators: 1, branded: false, createdAt: "2026-12-01T08:00:00.000Z" };
const LIST = "GET /api/v1/ops/institutions";
const CREATE = "POST /api/v1/ops/institutions";
const created = { slug: "ogledna", created: true, createdAt: "2026-12-01T08:00:00.000Z" };
const input = { slug: "ogledna", displayName: "Ogledna ustanova", aaiHomeOrg: "ogledna.example.hr", studentSeats: 10, teacherSeats: 2, networkEngineerSeats: 1, institutionAdminSeats: 1, requestRef: "web-created-1" };

describe("readInstitutions", () => {
  it("čita popis i zapisnik", async () => {
    const { options } = stub({ [LIST]: () => Response.json({ institutions: [institution], events: [], truncated: true }) });
    const read = await readInstitutions(options);
    expect(read).toMatchObject({ kind: "ready", data: { truncated: true } });
    if (read.kind === "ready") expect(read.data.institutions).toHaveLength(1);
  });
  it("prazan odgovor je stanje „prazno”, ne greška", async () => {
    const { options } = stub({ [LIST]: () => Response.json({ institutions: [], events: [], truncated: false }) });
    expect(await readInstitutions(options)).toEqual({ kind: "ready", data: { institutions: [], events: [], truncated: false } });
  });
  it("401 i 403 su „denied”, 500 i izuzetak „unavailable”", async () => {
    expect(await readInstitutions(stub({ [LIST]: () => Response.json({ error: "forbidden" }, { status: 403 }) }).options)).toEqual({ kind: "denied" });
    expect(await readInstitutions(stub({ [LIST]: () => Response.json({ error: "unauthenticated" }, { status: 401 }) }).options)).toEqual({ kind: "denied" });
    expect(await readInstitutions(stub({ [LIST]: () => Response.json({ error: "unavailable" }, { status: 503 }) }).options)).toEqual({ kind: "unavailable" });
    expect(await readInstitutions({ baseUrl, fetchImpl: async () => { throw new Error("mreža"); } })).toEqual({ kind: "unavailable" });
  });
  it("odgovor oblika izvan ugovora nije „ready”", async () => {
    expect((await readInstitutions(stub({ [LIST]: () => Response.json({ institutions: "x" }) }).options)).kind).toBe("unavailable");
  });
});

describe("pisanje", () => {
  it("unos ustanove šalje tijelo kakvo jest i javlja je li nova", async () => {
    const { options, seen } = stub({ [CREATE]: () => Response.json(created) });
    expect(await createInstitution(input, options)).toEqual({ kind: "done", created: true });
    expect(seen[0]).toMatchObject({ method: "POST", path: "/api/v1/ops/institutions", body: input });
    expect(await createInstitution(input, stub({ [CREATE]: () => Response.json({ ...created, created: false }) }).options)).toEqual({ kind: "done", created: false });
  });
  it("odbijanja se ne čitaju kao zapisano", async () => {
    const answer = (status: number) => stub({ [CREATE]: () => Response.json({ error: "x" }, { status }) }).options;
    expect(await createInstitution(input, answer(403))).toEqual({ kind: "denied" });
    expect(await createInstitution(input, answer(409))).toEqual({ kind: "conflict" });
    expect(await createInstitution(input, answer(422))).toEqual({ kind: "invalid" });
    expect(await createInstitution(input, answer(503))).toEqual({ kind: "failed" });
    expect(await createInstitution(input, { baseUrl, fetchImpl: async () => { throw new Error("x"); } })).toEqual({ kind: "failed" });
  });
  it("imenovanje administratora ide na putanju te ustanove; tuđa ili nepostojeća je „notFound”", async () => {
    const PATH = "POST /api/v1/ops/institutions/ogledna/administrators";
    const { options, seen } = stub({ [PATH]: () => Response.json({ slug: "ogledna", userId: "00000000-0000-4000-8000-000000000001", appointed: true, appointedAt: "2026-12-01T08:00:00.000Z" }) });
    expect(await appointAdministrator("ogledna", { hrEduPersonUniqueId: "a@b.hr", requestRef: "r" }, options)).toEqual({ kind: "done", created: true });
    expect(seen[0]!.body).toEqual({ hrEduPersonUniqueId: "a@b.hr", requestRef: "r" });
    expect(await appointAdministrator("nema", { hrEduPersonUniqueId: "a@b.hr", requestRef: "r" }, options)).toEqual({ kind: "notFound" });
  });
  it("znak: neobavezna polja idu kao null, slika samo uz vrstu", async () => {
    const PATH = "PUT /api/v1/ops/institutions/ogledna/branding";
    const { options, seen } = stub({ [PATH]: () => Response.json({ shortLabel: "OGL", universityNameHr: null, universityNameEn: null, logo: null, sourceUrl: null, permissionNote: null, updatedAt: "2026-12-01T08:00:00.000Z" }) });
    expect(await setBranding("ogledna", { shortLabel: "OGL", logoMediaType: null, logoBase64: null, requestRef: "r" }, options)).toEqual({ kind: "done" });
    expect(seen[0]!.body).toEqual({ shortLabel: "OGL", logoMediaType: null, logoBase64: null, universityNameHr: null, universityNameEn: null, sourceUrl: null, permissionNote: null, requestRef: "r" });
  });
});
