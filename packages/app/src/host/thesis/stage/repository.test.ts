// @vitest-environment jsdom
// NF-S-REPOZITORIJ-WEB: the client read, the rules of the choice and the section. Invented data only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { pdfBytes, readRepositoryPackage } from "../../../../../../src/client/repository-package";
import { checkChoice, metadataFile } from "./repository-model";
import { repositoryHr as t } from "./repository-messages.hr";
import { RepositoryPackageView, RepositorySection } from "./repository";
import { StageSection } from "./section";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Answer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code: string };
const fail = (status: number, code: string): Answer => ({ ok: false, status, code });
const DOC = "izmisljeni-dokument-1";
const pkg = {
  standard: "dublin-core",
  metadata: {
    title: "Izmišljena tema", creator: "Ivana Izmišljenović", advisor: "Marko Izmišljenić",
    committee: [{ name: { givenName: "Marko", familyName: "Izmišljenić" }, role: "chair" }, { name: null, role: "member" }],
    date: "2026-12-01T09:00:00.000Z", type: "master_thesis", publisher: "Izmišljeni fakultet", language: null, subject: [], description: "Izmišljeni sažetak.",
  },
  licence: null,
  pdf: { filename: "rad.pdf", revision: 3, format: "pdfa-2u", pdfBase64: "JVBERi0xLjcK", outputSha256: "a".repeat(64), reportHash: "b".repeat(64) },
  gaps: ["keywords", "language", "licence"],
} as never;

describe("readRepositoryPackage", () => {
  const call = (a: Answer) => vi.fn(async () => a) as never;
  it("200 is ready; 404, 409 and 401 are told apart; the rest is unavailable, never empty", async () => {
    expect(await readRepositoryPackage(DOC, call({ ok: true, status: 200, body: pkg }))).toMatchObject({ kind: "ready" });
    expect(await readRepositoryPackage(DOC, call(fail(404, "not_found")))).toEqual({ kind: "not-found" });
    expect(await readRepositoryPackage(DOC, call(fail(409, "conflict")))).toEqual({ kind: "not-defended" });
    expect(await readRepositoryPackage(DOC, call(fail(401, "unauthorized")))).toEqual({ kind: "signed-out" });
    expect(await readRepositoryPackage(DOC, call(fail(503, "unavailable")))).toEqual({ kind: "unavailable" });
    expect(await readRepositoryPackage(DOC, vi.fn(async () => { throw new TypeError("network"); }) as never)).toEqual({ kind: "unavailable" });
  });
  it("asks the contract operation with the work id and nothing else", async () => {
    const api = call(fail(404, "not_found"));
    await readRepositoryPackage(DOC, api);
    expect(api).toHaveBeenCalledWith("work.repository-package.get", { params: { documentId: DOC }, query: undefined, body: undefined });
  });
  it("decodes the pdf and refuses text that is not base64", () => {
    expect([...pdfBytes("JVBERi0xLjcK")!]).toEqual([37, 80, 68, 70, 45, 49, 46, 55, 10]);
    expect(pdfBytes("%%%")).toBeNull();
  });
});

describe("checkChoice", () => {
  const base = { access: "embargo", licence: "cc-by", embargoUntil: "" } as const;
  it("open access drops the date; an embargo needs a real future date", () => {
    expect(checkChoice({ ...base, access: "open", embargoUntil: "2030-01-01" }, "2026-12-13")).toMatchObject({ ok: true, choice: { embargoUntil: "" } });
    expect(checkChoice(base, "2026-12-13")).toEqual({ ok: false, problem: "embargoRequired" });
    expect(checkChoice({ ...base, embargoUntil: "2027-02-30" }, "2026-12-13")).toEqual({ ok: false, problem: "embargoInvalid" });
    expect(checkChoice({ ...base, embargoUntil: "sutra" }, "2026-12-13")).toEqual({ ok: false, problem: "embargoInvalid" });
    expect(checkChoice({ ...base, embargoUntil: "2026-12-13" }, "2026-12-13")).toEqual({ ok: false, problem: "embargoPast" });
    expect(checkChoice({ ...base, embargoUntil: "2027-06-01" }, "2026-12-13")).toMatchObject({ ok: true });
  });
  it("the metadata file carries the choice and no pdf bytes", () => {
    const text = metadataFile(pkg, { access: "open", licence: "cc-by-nc", embargoUntil: "" });
    expect(JSON.parse(text).access).toEqual({ kind: "open", licence: "cc-by-nc" });
    expect(text).not.toContain("pdfBase64");
  });
});

let root: Root | null = null;
async function mount(node: ReturnType<typeof h>): Promise<HTMLElement> {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(node); });
  return host;
}
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
const click = (host: HTMLElement, label: string) => act(async () => {
  [...host.querySelectorAll("button")].find((b) => b.textContent === label)!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
});
const change = (el: Element, value: string) => act(async () => {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
});

describe("the section", () => {
  const stageView = (s: string) => ({ stage: s, defenseAt: null, changedAt: null, changedByPart: "mentor" }) as never;
  it("is hidden before the defense and for the mentor; shown for the student after it", async () => {
    for (const [s, role] of [["defense_scheduled", "student"], ["none", "student"], ["defended", "mentor"]] as const) {
      const host = await mount(h(StageSection, { documentId: DOC, role, value: stageView(s), reload: () => {}, call: (() => vi.fn()) as never }));
      expect(host.querySelector('[data-testid="repository-section"]')).toBeNull();
      act(() => root?.unmount()); root = null; document.body.innerHTML = "";
    }
    const host = await mount(h(StageSection, { documentId: DOC, role: "student", value: stageView("defended"), reload: () => {}, call: (() => vi.fn()) as never }));
    expect(host.querySelector('[data-testid="repository-section"]')).not.toBeNull();
  });
  it("reads only on request; 404, 409 and 503 each have their own text, none is an empty package", async () => {
    for (const [r, text, role] of [
      [{ kind: "not-found" }, t.notFound, "alert"], [{ kind: "not-defended" }, t.notDefended, "status"], [{ kind: "unavailable" }, t.unavailable, "alert"],
    ] as const) {
      const read = vi.fn(async () => r) as never;
      const host = await mount(h(RepositorySection, { documentId: DOC, read }));
      expect(read).not.toHaveBeenCalled();
      await click(host, t.prepare);
      expect(host.querySelector(`[role="${role}"]`)?.textContent).toBe(text);
      expect(host.querySelector('[data-testid="repository-package"]')).toBeNull();
      act(() => root?.unmount()); root = null; document.body.innerHTML = "";
    }
  });
  it("shows the metadata and gaps (the licence gap is closed by the choice) and downloads both files", async () => {
    const save = vi.fn();
    const read = vi.fn(async () => ({ kind: "ready", value: pkg })) as never;
    const host = await mount(h(RepositorySection, { documentId: DOC, read, save, today: () => "2026-12-13" }));
    await click(host, t.prepare);
    expect(host.textContent).toContain("Izmišljena tema");
    expect(host.textContent).toContain(t.gaps.keywords);
    expect(host.textContent).not.toContain(t.gaps.licence);
    expect(host.textContent).toContain(t.how[0]!);
    await click(host, t.downloadPdf);
    expect(save).toHaveBeenCalledWith(expect.any(Blob), "rad.pdf");
    await click(host, t.downloadMetadata);
    expect(save).toHaveBeenLastCalledWith(expect.any(Blob), "metapodaci.json");
  });
  it("an embargo without a date downloads nothing and says why", async () => {
    const save = vi.fn();
    const host = await mount(h(RepositoryPackageView, { pkg, save, today: () => "2026-12-13" }));
    await change(host.querySelector('select[name="access"]')!, "embargo");
    await click(host, t.downloadPdf);
    expect(save).not.toHaveBeenCalled();
    expect(host.textContent).toContain(t.problems.embargoRequired);
    await change(host.querySelector('input[name="embargoUntil"]')!, "2027-06-01");
    await click(host, t.downloadMetadata);
    expect(save).toHaveBeenCalledTimes(1);
  });
  it("a pdf that is not base64 is reported, not saved", async () => {
    const save = vi.fn();
    const bad = { ...(pkg as object), pdf: { ...(pkg as { pdf: object }).pdf, pdfBase64: "%%%" } } as never;
    const host = await mount(h(RepositoryPackageView, { pkg: bad, save, today: () => "2026-12-13" }));
    await click(host, t.downloadPdf);
    expect(save).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(t.downloadFailed);
  });
});
