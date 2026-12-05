import { describe, expect, it } from "vitest";

import { readBranding, saveBranding, type Branding, type BrandingInput } from "./read";

const baseUrl = "https://ductura.example.invalid";
const HASH = "1913547d874960333601292df4fd16f70b82fa6067764e6cacaa823c4beb3817";
const demo: Branding = {
  shortLabel: "DEMO", universityNameHr: "Izmišljeno sveučilište", universityNameEn: "Invented University",
  logo: { url: `/api/v1/institution/branding/logo/${HASH}`, mediaType: "image/png", width: 1, height: 1, sha256: HASH, bytes: 70 },
  sourceUrl: "https://primjer.invalid/znak.png", permissionNote: "Izmišljena napomena o dopuštenju.", updatedAt: "2026-12-03T09:30:00.000Z",
};
const input: BrandingInput = { shortLabel: "DEMO", universityNameHr: "Izmišljeno sveučilište", universityNameEn: null, sourceUrl: null, permissionNote: "Izmišljena napomena.", logoMediaType: null, logoBase64: null };

describe("čitanje i spremanje znaka ustanove", () => {
  it("čita znak i vraća ga netaknutog", async () => {
    const calls: string[] = [];
    const fetchImpl = async (url: URL | RequestInfo, init?: RequestInit) => { calls.push(`${init?.method} ${new URL(String(url)).pathname}`); return Response.json(demo); };
    await expect(readBranding({ baseUrl, fetchImpl })).resolves.toEqual({ kind: "ready", branding: demo });
    expect(calls).toEqual(["GET /api/v1/institution/branding"]);
  });

  it.each([401, 403])("odgovor %s pri čitanju je 'nema ovlasti'", async (status) => {
    await expect(readBranding({ baseUrl, fetchImpl: async () => Response.json({ error: "forbidden" }, { status }) })).resolves.toEqual({ kind: "denied" });
  });

  it("pad poslužitelja, mreže i odgovor izvan ugovora pri čitanju je 'nedostupno'", async () => {
    await expect(readBranding({ baseUrl, fetchImpl: async () => Response.json({ error: "unavailable" }, { status: 503 }) })).resolves.toEqual({ kind: "unavailable" });
    await expect(readBranding({ baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unavailable" });
    await expect(readBranding({ baseUrl, fetchImpl: async () => Response.json({ ...demo, extra: 1 }) })).resolves.toEqual({ kind: "unavailable" });
  });

  it("sprema PUT-om i vraća spremljeni znak", async () => {
    const sent: { method?: string; path: string; body: unknown }[] = [];
    const fetchImpl = async (url: URL | RequestInfo, init?: RequestInit) => {
      sent.push({ method: init?.method, path: new URL(String(url)).pathname, body: JSON.parse(String(init?.body)) });
      return Response.json(demo);
    };
    await expect(saveBranding(input, { baseUrl, fetchImpl })).resolves.toEqual({ kind: "saved", branding: demo });
    expect(sent).toEqual([{ method: "PUT", path: "/api/v1/institution/branding", body: input }]);
  });

  it("odbijeno spremanje se nikad ne čita kao spremljeno", async () => {
    const answer = (status: number) => ({ baseUrl, fetchImpl: async () => Response.json({ error: "x" }, { status }) });
    await expect(saveBranding(input, answer(401))).resolves.toEqual({ kind: "signedOut" });
    await expect(saveBranding(input, answer(403))).resolves.toEqual({ kind: "denied" });
    await expect(saveBranding(input, answer(422))).resolves.toEqual({ kind: "invalid" });
    await expect(saveBranding(input, answer(503))).resolves.toEqual({ kind: "unavailable" });
    await expect(saveBranding(input, { baseUrl, fetchImpl: async () => { throw new Error("offline"); } })).resolves.toEqual({ kind: "unavailable" });
  });
});
