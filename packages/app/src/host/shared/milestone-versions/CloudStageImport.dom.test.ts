// @vitest-environment jsdom
// PROC-DRIVE-WEB: "Uvezi povijest verzija iz OneDrivea / Google Drivea" over a stand-in provider. Invented works and texts only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { StageVersions, WorkVersions } from "./StageVersions";
import type { Call } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const W = "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f";
const M1 = "7a2e4d63-9d2b-4c8f-8e3a-1b2c3d4e5f60";
const V1 = "9c4a6f85-bf4d-4ea1-8a5c-3d4e5f607182";
const V2 = "ad5b7096-c05e-4fb2-9b6d-4e5f60718293";
const CV1 = "ver-1";
const CV2 = "ver-2";
const SHA = "c".repeat(64);
const ok = (body: unknown, status = 200) => ({ ok: true, status, body });
type Input = { params?: Record<string, string>; query?: Record<string, string>; body?: { fileRef?: string; versionIds?: string[]; requestKey?: string } };
const kept = (versionId: string) => ({
  versionId, milestoneId: M1, source: "import", evidenceKind: "imported", fileFormat: "docx", rawByteLength: 900,
  confirmedMinute: "2026-12-08T10:15:00.000Z", sharedMinute: null,
});
const preview = (versionId: string, saved: string) => ({
  versionId, milestoneId: M1, contentSha256: SHA, source: "import", evidenceKind: "imported", provider: "microsoft",
  providerSavedAt: saved, fileFormat: "docx", rawByteLength: 900, expiresAt: "2026-12-09T10:00:00.000Z",
  content: { schemaVersion: 2, sources: [], nodes: [{ type: "paragraph", children: [{ text: `Ogledni tekst ${versionId}.`, marks: [] }] }] },
});

function server(over: Record<string, (input: Input) => unknown> = {}, connected = true, enabled = true) {
  let isConnected = connected;
  const table: Record<string, (input: Input) => unknown> = {
    "work.milestone-versions.get": () => ok({ versions: [kept(V1)] }),
    "work.milestone-versions.cloud-source.get": ({ params }) => params!.versionId === V1
      ? ok({ versionId: V1, source: "import", provider: "google", providerSavedAt: "2026-12-07T09:00:00.000Z" })
      : { ok: false, status: 404, code: "not_found" },
    "cloud-imports.providers.get": () => ok({ providers: [
      { provider: "microsoft", enabled, connected: isConnected }, { provider: "google", enabled: false, connected: false },
    ] }),
    "work.cloud-imports.connect.post": () => ok({ authorizationUrl: "https://lazni-pruzatelj.example/odobri", expiresAt: "2026-12-09T10:00:00.000Z" }),
    "cloud-imports.disconnect.post": () => { isConnected = false; return ok(undefined, 204); },
    "work.cloud-imports.versions.get": ({ params, query }) => ok({
      provider: params!.provider, fileRef: query!.fileRef, versions: [
        { versionId: CV1, savedAt: "2026-12-06T08:00:00.000Z", byteLength: 1200 }, { versionId: CV2, savedAt: "2026-12-07T08:30:00.000Z", byteLength: null },
      ],
    }),
    "work.cloud-imports.milestone-versions.post": ({ body }) => ok({
      versions: body!.versionIds!.map((id) => preview(`${id === CV1 ? "11111111" : "22222222"}-1111-4111-8111-111111111111`, id === CV1 ? "2026-12-06T08:00:00.000Z" : "2026-12-07T08:30:00.000Z")),
    }, 201),
    "work.milestone-versions.confirm.post": ({ params }) => ok({ versionId: params!.versionId, confirmedMinute: "2026-12-09T08:00:00.000Z" }),
    ...over,
  };
  return vi.fn(async (id: string, input: Input) => table[id]!(input)) as unknown as Call & ReturnType<typeof vi.fn>;
}

describe("CloudStageImport", () => {
  let root: Root | undefined;
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
  });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const settle = async () => { for (let i = 0; i < 12; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (call: Call, onSessionEnd?: () => void) => {
    const host = document.body.appendChild(document.createElement("main"));
    root = createRoot(host);
    act(() => root!.render(h(WorkVersions, { documentId: W, call, student: true, onSessionEnd, children: h("ul", null, h("li", null, h(StageVersions, { milestoneId: M1, stage: "Nacrt" }))) })));
    await settle();
    return host;
  };
  const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith(text));
  const click = async (text: string) => { await act(async () => { button(text)!.click(); }); await settle(); };
  const open = async (call: Call) => { const host = await mount(call); await click("Uvezi povijest verzija"); return host; };
  const calls = (call: Call & ReturnType<typeof vi.fn>, id: string) => call.mock.calls.filter((c) => c[0] === id);
  const clean = async () => {
    const result = await axe.run(document.body, { rules: { "color-contrast": { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  };
  const type = async (label: string, value: string) => {
    const input = [...document.querySelectorAll("input")].find((i) => i.labels?.[0]?.textContent?.startsWith(label))!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
    await act(async () => { setter.call(input, value); input.dispatchEvent(new Event("input", { bubbles: true })); });
  };

  it("says what is read and what is not before anything is sent to a provider", async () => {
    const call = server({}, false);
    await open(call);
    const text = document.querySelector("dialog")!.textContent!;
    expect(text).toContain("Što se čita");
    expect(text).toContain("Samo jedan dokument");
    expect(text).toContain("Što se ne čita");
    expect(calls(call, "work.cloud-imports.connect.post")).toHaveLength(0);
    expect(text).not.toMatch(/sumnjiv|\d+\s*%/i);
    await clean();
  });

  it("connecting starts only after the student picks a provider and asks to continue", async () => {
    const call = server({}, false);
    await open(call);
    expect(button("Nastavi na prijavu")).toBeUndefined();
    await click("OneDrive");
    await click("Nastavi na prijavu");
    expect(calls(call, "work.cloud-imports.connect.post")[0]![1]).toMatchObject({ params: { documentId: W, provider: "microsoft" }, body: { returnPath: "/" } });
    expect(document.querySelector<HTMLAnchorElement>("dialog a")!.href).toBe("https://lazni-pruzatelj.example/odobri");
  });

  it("a provider the institution has not switched on cannot be chosen", async () => {
    await open(server({}, false, false));
    expect(button("OneDrive")!.hasAttribute("disabled")).toBe(true);
    expect(button("OneDrive")!.textContent).toContain("nije uključeno za ustanovu");
  });

  it("lists the versions of one file, previews the ticked ones, keeps nothing until confirmed, then saves each", async () => {
    const call = server();
    const host = await open(call);
    await click("OneDrive");
    await type("Oznaka datoteke", "izmisljena-datoteka");
    await click("Prikaži verzije");
    expect(calls(call, "work.cloud-imports.versions.get")[0]![1]).toMatchObject({ params: { documentId: W, provider: "microsoft" }, query: { fileRef: "izmisljena-datoteka" } });
    const boxes = [...document.querySelectorAll<HTMLInputElement>("dialog input[type=checkbox]")];
    expect(boxes).toHaveLength(2);
    await click("Pregledaj označene");
    expect(document.querySelector("dialog [role=alert]")?.textContent).toBe("Označite barem jednu verziju.");
    expect(calls(call, "work.cloud-imports.milestone-versions.post")).toHaveLength(0);
    await act(async () => { boxes[0]!.click(); boxes[1]!.click(); });
    await click("Pregledaj označene");
    expect(calls(call, "work.cloud-imports.milestone-versions.post")[0]![1]).toMatchObject({
      params: { documentId: W, provider: "microsoft", milestoneId: M1 }, body: { fileRef: "izmisljena-datoteka", versionIds: [CV2, CV1] },
    });
    expect(document.querySelector("[data-testid=cloud-stage-previews]")!.textContent).toContain("Ogledni tekst");
    expect(calls(call, "work.milestone-versions.confirm.post")).toHaveLength(0);
    await click("Potvrdi označene");
    expect(calls(call, "work.milestone-versions.confirm.post")).toHaveLength(2);
    expect(host.querySelector("[role=status]")?.textContent).toBe("Verzije su spremljene na poslužitelju.");
    expect(calls(call, "work.milestone-versions.get").length).toBeGreaterThan(1);
  });

  it("a lost answer says it is not known, keeps the ticks and goes again with the same key; other ticks take a new one", async () => {
    const call = server({ "work.cloud-imports.milestone-versions.post": () => ({ ok: false, status: 503, code: "unavailable" }) });
    await open(call);
    await click("OneDrive");
    await type("Oznaka datoteke", "izgubljen-odgovor");
    await click("Prikaži verzije");
    const boxes = [...document.querySelectorAll<HTMLInputElement>("dialog input[type=checkbox]")];
    await act(async () => { boxes[0]!.click(); });
    await click("Pregledaj označene");
    expect(document.querySelector("dialog [role=alert]")?.textContent).toBe("Nije poznato jesu li verzije pročitane iz oblaka. Pokušajte ponovno: iste se verzije neće učitati dvaput.");
    expect(boxes[0]!.checked).toBe(true);
    await click("Pregledaj označene");
    await act(async () => { boxes[1]!.click(); });
    await click("Pregledaj označene");
    const keys = calls(call, "work.cloud-imports.milestone-versions.post").map((c) => (c[1] as Input).body!.requestKey);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it("a bad file reference is refused before anything is sent", async () => {
    const call = server();
    await open(call);
    await click("OneDrive");
    await click("Prikaži verzije");
    expect(document.querySelector("dialog [role=alert]")?.textContent).toBe("Upišite oznaku datoteke.");
    await type("Oznaka datoteke", "ne valja/ovo");
    await click("Prikaži verzije");
    expect(document.querySelector("dialog [role=alert]")?.textContent).toBe("Oznaka datoteke nije ispravna.");
    expect(calls(call, "work.cloud-imports.versions.get")).toHaveLength(0);
  });

  it("an expired preview is said so and stays for another try; nothing is claimed saved", async () => {
    const call = server({ "work.milestone-versions.confirm.post": () => ({ ok: false, status: 409, code: "import_expired" }) });
    await open(call);
    await click("OneDrive");
    await type("Oznaka datoteke", "izmisljena-datoteka");
    await click("Prikaži verzije");
    await act(async () => { document.querySelector<HTMLInputElement>("dialog input[type=checkbox]")!.click(); });
    await click("Pregledaj označene");
    await click("Potvrdi označene");
    expect(document.querySelector("dialog [role=alert]")?.textContent).toBe("Pregled je istekao. Pregledajte verzije ponovno.");
    expect(document.querySelector("[role=status]")).toBeNull();
  });

  it("withdrawing access goes through the provider route and returns to the first screen", async () => {
    const call = server();
    await open(call);
    await click("OneDrive");
    await click("Povuci pristup");
    expect(calls(call, "cloud-imports.disconnect.post")[0]![1]).toMatchObject({ params: { provider: "microsoft" } });
    expect(document.querySelector("dialog")!.textContent).toContain("Pristup je povučen.");
    expect(document.querySelector("dialog")!.textContent).toContain("Što se čita");
  });

  it("deleting confirmed versions is honestly unavailable: a disabled button with its reason", async () => {
    await open(server());
    await click("OneDrive");
    const del = button("Izbriši uvezene verzije")!;
    expect(del.hasAttribute("disabled")).toBe(true);
    expect(document.getElementById(del.getAttribute("aria-describedby")!)!.textContent).toContain("trenutačno nije dostupno");
    await clean();
  });

  it("each kept version names its source: the provider and its time, or a file", async () => {
    const host = await mount(server({ "work.milestone-versions.get": () => ok({ versions: [kept(V1), kept(V2)] }) }));
    const items = [...host.querySelectorAll("li li")].map((li) => li.textContent!);
    expect(items[0]).toContain("Uvezeno iz oblaka: Google Drive, verzija od 7. 12. 2026. 10:00");
    expect(items[1]).toContain("Uvezeno iz datoteke");
  });

  it("a source that cannot be read is not shown as a file: the origin stays unknown", async () => {
    const host = await mount(server({ "work.milestone-versions.cloud-source.get": () => ({ ok: false, status: 503, code: "unavailable" }) }));
    const text = host.querySelector("li li")!.textContent!;
    expect(text).toContain("Izvor verzije trenutačno nije moguće provjeriti.");
    expect(text).not.toContain("Uvezeno iz datoteke");
  });

  it("an ended session reaches the host", async () => {
    const end = vi.fn();
    const call = server({ "cloud-imports.providers.get": () => ({ ok: false, status: 401, code: "unauthorized" }) });
    await mount(call, end);
    await click("Uvezi povijest verzija");
    expect(end).toHaveBeenCalled();
  });
});
