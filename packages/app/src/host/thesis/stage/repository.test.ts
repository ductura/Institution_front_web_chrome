// @vitest-environment jsdom
// NF-S-REPOZITORIJ-WEB: the client read, the rules of the choice and the section. Invented data only.
import { createHash, webcrypto } from "node:crypto";

import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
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
    title: "Ogledna tema", creator: "Ivana Oglednović", advisor: "Marko Oglednić",
    committee: [{ name: { givenName: "Marko", familyName: "Oglednić" }, role: "chair" }, { name: null, role: "member" }],
    date: "2026-12-01T09:00:00.000Z", type: "master_thesis", publisher: "Ogledni fakultet", language: null, subject: [], description: "Ogledni sažetak.",
  },
  licence: null,
  pdf: { filename: "rad.pdf", revision: 3, format: "pdfa-2u", pdfBase64: "JVBERi0xLjcK", outputSha256: "a".repeat(64), reportHash: "b".repeat(64) },
  gaps: ["keywords", "language", "licence"],
} as never;

const SECOND = "work.repository-package-second.get";
type Second = { metadata: object; details: object; attachments: { attachmentId: string; title: string }[]; gaps: string[] };
const second = (name: string) => structuredClone((vectors as unknown as { route: string; name: string; response: { body: unknown } }[])
  .find((v) => v.route === SECOND && v.name === name)!.response.body) as Second;

describe("readRepositoryPackage", () => {
  /** An older server: the second version is not there, the first gives the answer. */
  const call = (a: Answer) => vi.fn(async (id: string) => (id === SECOND ? fail(404, "not_found") : a)) as never;
  it("200 is ready; 404, 409 and 401 are told apart; the rest is unavailable, never empty", async () => {
    expect(await readRepositoryPackage(DOC, call({ ok: true, status: 200, body: pkg }))).toMatchObject({ kind: "ready" });
    expect(await readRepositoryPackage(DOC, call(fail(404, "not_found")))).toEqual({ kind: "not-found" });
    expect(await readRepositoryPackage(DOC, call(fail(409, "conflict")))).toEqual({ kind: "not-defended" });
    expect(await readRepositoryPackage(DOC, call(fail(401, "unauthorized")))).toEqual({ kind: "signed-out" });
    expect(await readRepositoryPackage(DOC, call(fail(503, "unavailable")))).toEqual({ kind: "unavailable" });
    expect(await readRepositoryPackage(DOC, vi.fn(async () => { throw new TypeError("network"); }) as never)).toEqual({ kind: "unavailable" });
  });
  it("asks the contract operations with the work id and nothing else", async () => {
    const api = call(fail(404, "not_found"));
    await readRepositoryPackage(DOC, api);
    const input = { params: { documentId: DOC }, query: undefined, body: undefined };
    expect((api as ReturnType<typeof vi.fn>).mock.calls).toEqual([[SECOND, input], ["work.repository-package.get", input]]);
  });
  it("the second version answers alone; only its 404 asks for the first", async () => {
    const only = async (a: Answer) => {
      const api = vi.fn(async (_id: string) => a);
      const read = await readRepositoryPackage(DOC, api as never);
      expect(api.mock.calls.map(([id]) => id)).toEqual([SECOND]);
      return read;
    };
    for (const name of ["pdfa-2u", "plain-pdf"]) {
      expect(await only({ ok: true, status: 200, body: second(name) })).toEqual({ kind: "ready", value: second(name) });
    }
    expect(await only(fail(409, "conflict"))).toEqual({ kind: "not-defended" });
    expect(await only(fail(401, "unauthorized"))).toEqual({ kind: "signed-out" });
    expect(await only(fail(503, "unavailable"))).toEqual({ kind: "unavailable" });
    const { attachments: _without, ...broken } = second("pdfa-2u");
    expect(await only({ ok: true, status: 200, body: broken })).toEqual({ kind: "unavailable" });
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
afterEach(() => { vi.unstubAllGlobals(); act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });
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
    expect(host.textContent).toContain("Ogledna tema");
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

describe("the second version of the package", () => {
  const show = (pkg: Second, props: object = {}) => mount(h(RepositoryPackageView, { pkg: pkg as never, save: vi.fn(), today: () => "2026-12-13", ...props }));
  const filled = (patch: object): Second => ({ ...second("pdfa-2u"), details: { ...second("pdfa-2u").details, ...patch } });

  it("shows every language, the funding, the statement and the saved access, and asks for no choice", async () => {
    const host = await show(filled({ funding: "Izmišljena zaklada", statement: "Izmišljena izjava" }));
    for (const text of ["Jezik: hrvatski", "Vrsta rada: Diplomski rad", "Naslov (engleski): Memory in learning", "Sažetak (engleski): A short abstract.",
      "Financiranje: Izmišljena zaklada", "Izjava uz rad: Izmišljena izjava", "Pristup radu: embargo do 29.02.2028."]) expect(host.textContent).toContain(text);
    expect(host.textContent).not.toContain("Naslov (hrvatski)");
    expect(host.querySelector("select, input")).toBeNull();
  });
  it("names the saved licence of open access and the licence after an embargo", async () => {
    const open = await show(filled({ access: { kind: "open", licence: "cc-by-nc" } }));
    expect(open.textContent).toContain(`Pristup radu: ${t.licences["cc-by-nc"]}`);
    act(() => root?.unmount()); root = null;
    const later = await show(filled({ access: { kind: "embargo", until: "2028-02-29", licence: "cc-by" } }));
    expect(later.textContent).toContain(`embargo do 29.02.2028., zatim ${t.licences["cc-by"]}`);
  });
  it("lists every gap the server reports, the access among them, and still downloads", async () => {
    const save = vi.fn();
    const host = await show(second("plain-pdf"), { save });
    const gaps = [...host.querySelectorAll(`[aria-label="${t.gapsTitle}"] li`)].map((li) => li.textContent);
    expect(gaps).toEqual([t.gaps.abstract, t.gaps.keywords, t.gaps.language, t.gaps.access, t.gaps.pdfa]);
    expect(host.textContent).toContain(t.attachmentsNone);
    await click(host, t.downloadPdf);
    expect(save).toHaveBeenCalledWith(expect.any(Blob), "rad.pdf");
  });
  it("the metadata file carries the saved details and the attachments, not a choice of this screen", () => {
    const file = JSON.parse(metadataFile(second("pdfa-2u") as never, { access: "open", licence: "cc-by", embargoUntil: "" }));
    expect(file).toMatchObject({ details: second("pdfa-2u").details, attachments: second("pdfa-2u").attachments, access: { kind: "embargo", until: "2028-02-29", licence: null } });
  });
  it("saves an attachment that matches the package, and says so when it does not or cannot be read", async () => {
    vi.stubGlobal("crypto", webcrypto);
    const bytes = Buffer.from("a,b\n1,2\n");
    const item = { ...second("pdfa-2u").attachments[0]!, byteSize: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") };
    const read = (content: Buffer) => ({ kind: "ok", attachment: { ...item, byteSize: content.length, sha256: createHash("sha256").update(content).digest("hex") }, contentBase64: content.toString("base64") });
    const press = async (host: HTMLElement) => {
      await act(async () => { host.querySelector<HTMLButtonElement>(`button[aria-label="Preuzmi datoteku: ${item.title}"]`)!.click(); });
      await act(async () => { await new Promise((done) => setTimeout(done, 20)); });
    };
    for (const [answer, saved] of [[read(bytes), true], [read(Buffer.from("x,y\n3,4\n")), false], [{ kind: "unavailable" }, false]] as const) {
      const save = vi.fn();
      const file = vi.fn(async () => answer) as never;
      const host = await show({ ...second("pdfa-2u"), attachments: [item] }, { save, file });
      await press(host);
      expect(file).toHaveBeenCalledWith(item.attachmentId);
      expect(save).toHaveBeenCalledTimes(saved ? 1 : 0);
      expect(host.querySelector('[role="alert"]') === null).toBe(saved);
      act(() => root?.unmount()); root = null; document.body.innerHTML = "";
    }
  });
  it("reads the package again on request, after the data was filled in", async () => {
    const answers = [second("plain-pdf"), second("pdfa-2u")];
    const read = vi.fn(async () => ({ kind: "ready", value: answers.shift() })) as never;
    const host = await mount(h(RepositorySection, { documentId: DOC, read }));
    await click(host, t.prepare);
    expect(host.textContent).toContain(t.gaps.access);
    await click(host, t.refresh);
    expect(host.textContent).not.toContain(t.gaps.access);
    expect(host.textContent).toContain("Memory in learning");
  });
});
