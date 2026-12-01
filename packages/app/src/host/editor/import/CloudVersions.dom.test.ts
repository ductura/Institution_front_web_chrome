// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { CloudVersions } from "./CloudVersions";

// F4-PM2-R21 (M8.11): the cloud section over a fake api. Invented ids and text.
const D = "33333333-3333-4333-8333-333333333333";
const I = "22222222-2222-4222-8222-222222222222";
const REF = "izmisljeni-dokument.1";
const PREVIEW_BODY = {
  importId: I, manifestSha256: "a".repeat(64), source: "import", evidenceKind: "imported", importKind: "cloud-version", fileFormat: "docx",
  content: { schemaVersion: 2, sources: [], nodes: [{ type: "paragraph", id: "p1", children: [{ type: "text", text: "Izmišljeni tekst verzije.", marks: [] }] }] },
  traces: [], rawByteLength: 10, fileName: "rad.docx", savedAt: "2026-11-20T10:05:00.000Z", baseRevision: 1, expiresAt: "2026-11-25T12:00:00.000Z",
};
const ok = (body: unknown, status = 200) => ({ ok: true, status, body });
const providers = (microsoftConnected: boolean) => ok({ providers: [{ provider: "microsoft", enabled: true, connected: microsoftConnected }, { provider: "google", enabled: false, connected: false }] });

let root: Root;
let host: HTMLDivElement;
beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });
beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
const button = (text: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.startsWith(text))!;
function fakeApi(answers: Record<string, unknown>) {
  const calls: { id: string; input: unknown }[] = [];
  const api = (async (id: string, input: unknown) => { calls.push({ id, input }); return answers[id]; }) as never;
  return { api, calls };
}
async function mount(answers: Record<string, unknown>, onPreview = vi.fn()) {
  const { api, calls } = fakeApi(answers);
  act(() => root.render(h(CloudVersions, { documentId: D, call: api, onPreview })));
  await settle();
  return { calls, onPreview };
}
async function type(value: string) {
  const input = host.querySelector<HTMLInputElement>("#uvoz-oblak-datoteka")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

describe("CloudVersions", () => {
  it("offers a provider the institution left off only as disabled", async () => {
    await mount({ "cloud-imports.providers.get": providers(false) });
    expect(button("Google Drive").disabled).toBe(true);
    expect(button("Google Drive").textContent).toContain("nije uključeno");
    expect(button("OneDrive").disabled).toBe(false);
  });

  it("asks for the consent page, and links to it, when the provider is not connected", async () => {
    const { calls } = await mount({
      "cloud-imports.providers.get": providers(false),
      "work.cloud-imports.connect.post": ok({ authorizationUrl: "https://prijava.example/odobrenje", expiresAt: "2026-11-25T12:00:00.000Z" }),
    });
    await act(async () => button("OneDrive").click());
    await act(async () => button("Poveži").click());
    await settle();
    expect(calls.find((c) => c.id === "work.cloud-imports.connect.post")).toBeTruthy();
    expect(host.querySelector("a")?.getAttribute("href")).toBe("https://prijava.example/odobrenje");
  });

  it("lists versions newest first and hands the preview up; nothing is imported here", async () => {
    const { calls, onPreview } = await mount({
      "cloud-imports.providers.get": providers(true),
      "work.cloud-imports.versions.get": ok({ provider: "microsoft", fileRef: REF, complete: false, versions: [
        { versionId: "v1", savedAt: "2026-11-01T10:00:00.000Z", byteLength: 10 },
        { versionId: "v2", savedAt: "2026-11-02T10:00:00.000Z", byteLength: null },
      ] }),
      "work.cloud-imports.versions.post": ok(PREVIEW_BODY, 201),
    });
    await act(async () => button("OneDrive").click());
    await type(REF);
    await act(async () => button("Prikaži verzije").click());
    await settle();
    const items = [...host.querySelectorAll("li")].map((li) => li.textContent);
    expect(items[0]).toContain("2026-11-02");
    expect(items[1]).toContain("2026-11-01");
    await act(async () => host.querySelector<HTMLButtonElement>("li button")!.click());
    await settle();
    expect(onPreview).toHaveBeenCalledOnce();
    expect(onPreview.mock.calls[0]![0]).toMatchObject({ importId: I, words: 3 });
    expect(calls.map((c) => c.id)).not.toContain("work.imports.confirm.post");
  });

  it("ignores a versions answer that arrives after the file reference was changed", async () => {
    let release!: (answer: unknown) => void;
    const slow = new Promise((resolve) => { release = resolve; });
    const calls: { id: string; input: unknown }[] = [];
    const api = (async (id: string, input: unknown) => {
      calls.push({ id, input });
      if (id === "work.cloud-imports.versions.get") return slow;
      return id === "cloud-imports.providers.get" ? providers(true) : ok(PREVIEW_BODY, 201);
    }) as never;
    act(() => root.render(h(CloudVersions, { documentId: D, call: api, onPreview: vi.fn() })));
    await settle();
    await act(async () => button("OneDrive").click());
    await type(REF);
    await act(async () => button("Prikaži verzije").click());
    await type("drugi-dokument.2");
    await act(async () => release(ok({ provider: "microsoft", fileRef: REF, complete: true, versions: [{ versionId: "v1", savedAt: "2026-11-01T10:00:00.000Z", byteLength: 10 }] })));
    await settle();
    expect(host.querySelectorAll("li").length).toBe(0);
    expect(button("Prikaži verzije").disabled).toBe(false);
    expect(calls.some((c) => c.id === "work.cloud-imports.versions.post")).toBe(false);
  });

  it("says plainly when the provider is not connected or the work is not the student's", async () => {
    await mount({
      "cloud-imports.providers.get": providers(true),
      "work.cloud-imports.versions.get": { ok: false, status: 404, code: "not_found" },
    });
    await act(async () => button("OneDrive").click());
    await type(REF);
    await act(async () => button("Prikaži verzije").click());
    await settle();
    expect(host.querySelector("[data-cloud-message]")?.textContent).toBe("Rad ili datoteka nisu pronađeni.");
    expect(host.querySelector("li")).toBeNull();
  });

  it("does not call the server for an empty or malformed file name", async () => {
    const { calls } = await mount({ "cloud-imports.providers.get": providers(true) });
    await act(async () => button("OneDrive").click());
    await act(async () => button("Prikaži verzije").click());
    expect(host.querySelector("[data-cloud-message]")?.textContent).toBe("Upišite oznaku datoteke.");
    await type("ne smije biti razmak");
    await act(async () => button("Prikaži verzije").click());
    await settle();
    expect(host.querySelector("[data-cloud-message]")?.textContent).toBe("Oznaka datoteke nije ispravna.");
    expect(calls.map((c) => c.id)).toEqual(["cloud-imports.providers.get"]);
  });

  it("keeps a successful revocation and locks the controls while it is pending", async () => {
    let release!: (value: unknown) => void;
    const pending = new Promise((resolve) => { release = resolve; });
    const answers: Record<string, unknown> = { "cloud-imports.providers.get": providers(true), "cloud-imports.disconnect.post": pending };
    const api = (async (id: string) => answers[id]) as never;
    act(() => root.render(h(CloudVersions, { documentId: D, call: api, onPreview: vi.fn() })));
    await settle();
    await act(async () => button("OneDrive").click());
    await act(async () => { button("Povuci pristup").click(); });
    expect(host.querySelector<HTMLInputElement>("#uvoz-oblak-datoteka")!.disabled).toBe(true);
    expect(button("OneDrive").disabled).toBe(true);
    await act(async () => { release(ok(undefined, 204)); });
    await settle();
    expect(host.querySelector("[data-cloud-message]")?.textContent).toBe("Pristup je povučen.");
    expect(host.querySelector("#uvoz-oblak-datoteka")).toBeNull();
    expect(button("Poveži")).toBeTruthy();
  });

  it("lets a student withdraw access to a provider the institution has since switched off", async () => {
    const answers: Record<string, unknown> = {
      "cloud-imports.providers.get": ok({ providers: [{ provider: "microsoft", enabled: false, connected: true }, { provider: "google", enabled: false, connected: false }] }),
      "cloud-imports.disconnect.post": ok(undefined, 204),
    };
    const { calls } = await mount(answers);
    expect(button("OneDrive").disabled).toBe(false);
    expect(button("Google Drive").disabled).toBe(true);
    await act(async () => button("OneDrive").click());
    expect(host.querySelector("#uvoz-oblak-datoteka")).toBeNull();
    expect(host.textContent).not.toContain("Poveži");
    await act(async () => { button("Povuci pristup").click(); });
    await settle();
    expect(calls.map((c) => c.id)).toContain("cloud-imports.disconnect.post");
    expect(host.querySelector("[data-cloud-message]")?.textContent).toBe("Pristup je povučen.");
    expect(host.textContent).not.toContain("Poveži");
  });

  it("shows unavailable, not an empty list, when the provider list cannot be read", async () => {
    await mount({ "cloud-imports.providers.get": { ok: false, status: 503, code: "unavailable" } });
    expect(host.querySelector("[data-cloud-message]")?.textContent).toContain("trenutačno nije dostupno");
  });
});
