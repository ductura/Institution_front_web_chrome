// @vitest-environment jsdom
// WEB-USTANOVA-ZNAK: the loading screen as it runs in the browser, over a stubbed fetch with invented answers:
// the server's mark when it comes, the neutral Ductura mark while it is awaited, absent or failed, and no wait.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Session } from "../../../../src/client/api.ts";
import { InstitutionLoading, RailInstitutionMark } from "./InstitutionLoading";
import { institutionLoadingContext } from "./institution-loading";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HOME = "/fakultet/demo/student/moji-zadaci";
const HASH = "1913547d874960333601292df4fd16f70b82fa6067764e6cacaa823c4beb3817";
const student: Session = { role: "student", roles: ["student"], displayName: "Ogledni student", institution: "Ogledni fakultet", institutionSlug: "demo" };
const context = institutionLoadingContext(student, HOME, HOME)!;
const answer = {
  shortLabel: "DEMO", universityNameHr: "Ogledno sveučilište", universityNameEn: "Invented University",
  logo: { url: `/api/v1/institution/branding/logo/${HASH}`, mediaType: "image/png", width: 1, height: 1, sha256: HASH, bytes: 70 },
  sourceUrl: null, permissionNote: null, updatedAt: "2026-12-03T09:30:00.000Z",
};

let root: Root | null = null;
let host: HTMLElement | null = null;
const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
const urls: string[] = [];

async function mount(props: { context: typeof context | null; locale: "hr" | "en" }) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(InstitutionLoading, props)); });
}
const stubFetch = (reply: () => Promise<Response>) => vi.stubGlobal("fetch", async (input: RequestInfo | URL) => { urls.push(String(input instanceof Request ? input.url : input)); return reply(); });

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null; urls.length = 0;
  vi.unstubAllGlobals();
});

describe("ekran učitavanja ustanove sa znakom s poslužitelja", () => {
  it("uspjeh: pokazuje oznaku, naziv sveučilišta na jeziku sučelja i logo s poslužitelja", async () => {
    stubFetch(async () => Response.json(answer));
    await mount({ context, locale: "hr" });
    await settle();
    expect(urls.map((u) => new URL(u, "https://x.invalid").pathname)).toEqual(["/api/v1/institution/branding"]);
    const img = host!.querySelector("img")!;
    expect(img.getAttribute("src")).toBe(answer.logo.url);
    expect(img.getAttribute("alt")).toBe("");
    expect(host!.textContent).toContain("Ogledno sveučilište");
    expect(host!.textContent).not.toContain("Invented University");
  });

  it("zadržava mjesta za znak i naziv sveučilišta dok čeka odgovor i nakon pogreške slike", async () => {
    let respond!: (response: Response) => void;
    stubFetch(() => new Promise<Response>((resolve) => { respond = resolve; }));
    await mount({ context, locale: "hr" });
    const heading = host!.querySelector("h1")!;
    const mark = heading.previousElementSibling!;
    const university = heading.nextElementSibling!;
    expect(mark.textContent).toBe("D");
    expect(university.textContent).toBe("");
    await act(async () => { respond(Response.json(answer)); });
    await settle();
    expect(heading.nextElementSibling).toBe(university);
    expect(university.textContent).toBe(answer.universityNameHr);
    act(() => { mark.querySelector("img")!.dispatchEvent(new Event("error")); });
    expect(heading.previousElementSibling).toBe(mark);
    expect(mark.textContent).toBe(answer.shortLabel);
  });

  it("uspjeh na engleskom ne pokazuje hrvatski naziv", async () => {
    stubFetch(async () => Response.json({ ...answer, logo: null }));
    await mount({ context, locale: "en" });
    await settle();
    expect(host!.textContent).toContain("Invented University");
    expect(host!.textContent).not.toContain("Ogledno sveučilište");
    expect(host!.querySelector("img")).toBeNull();
    expect(host!.textContent).toContain("DEMO");
  });

  it.each([
    ["ustanova bez znaka", async () => Response.json({ shortLabel: null, universityNameHr: null, universityNameEn: null, logo: null, sourceUrl: null, permissionNote: null, updatedAt: null })],
    ["odbijen odgovor", async () => Response.json({ error: "unauthorized" }, { status: 401 })],
    ["pad poslužitelja", async () => Response.json({ error: "unavailable" }, { status: 503 })],
    ["pad mreže", async () => { throw new Error("offline"); }],
  ])("zamjena: %s ostavlja neutralni Ductura znak", async (_name, reply) => {
    stubFetch(reply);
    await mount({ context, locale: "hr" });
    await settle();
    expect(host!.querySelector("img")).toBeNull();
    expect(host!.textContent).toContain("Ogledni fakultet");
    expect(host!.querySelector("h1")?.previousElementSibling?.textContent).toBe("D");
  });

  it("navigacija ne čeka: zaslon je potpun i prije odgovora, a odgovor koji nikad ne stigne ništa ne zadržava", async () => {
    stubFetch(() => new Promise<Response>(() => undefined));
    await mount({ context, locale: "hr" });
    // No settle: the first render already shows the confirmed institution with the neutral mark.
    expect(host!.querySelector("h1")?.textContent).toBe("Ogledni fakultet");
    expect(host!.querySelector("h1")?.previousElementSibling?.textContent).toBe("D");
    expect(host!.querySelector("img")).toBeNull();
    await act(async () => { root!.unmount(); });
    root = null;
  });

  it("bez potvrđene ustanove ne čita ništa", async () => {
    stubFetch(async () => Response.json(answer));
    await mount({ context: null, locale: "hr" });
    await settle();
    expect(urls).toEqual([]);
    expect(host!.querySelector("img")).toBeNull();
  });

  it("školjka koja preusmjerava ne čita znak: navigacija ne ovisi o njemu", () => {
    const shell = readFileSync(join(import.meta.dirname, "SignedInHost.tsx"), "utf8");
    expect(shell).not.toMatch(/readInstitutionBranding|institution-branding/);
  });
});

describe("FAK-5: znak fakulteta u bočnoj traci", () => {
  const rail = async (reply: () => Promise<Response>) => {
    stubFetch(reply);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root!.render(createElement(RailInstitutionMark, { slug: "demo", locale: "hr" })); });
    await settle();
  };

  it("pokazuje logo, a bez loga kraticu fakulteta", async () => {
    await rail(async () => Response.json(answer));
    expect(host!.querySelector("img")!.getAttribute("src")).toBe(answer.logo.url);
    await act(async () => { host!.querySelector("img")!.dispatchEvent(new Event("error")); });
    expect(host!.textContent).toBe("DEMO");
  });

  it("ne pokazuje ništa kad poslužitelj ne kaže ni logo ni kraticu", async () => {
    await rail(async () => new Response(null, { status: 500 }));
    expect(host!.innerHTML).toBe("");
  });
});
