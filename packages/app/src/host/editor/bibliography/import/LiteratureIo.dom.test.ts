// @vitest-environment jsdom
// WEB-LIT-UVOZ: the file import with a preview, and the export. Invented texts only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { LiteratureIo } from "./LiteratureIo";
import type { LiteratureCall } from "./literature-io-model";
import { literatureIoHr as t } from "./messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const BIB = `@book{a1,\n  author = {Kovač, Ana},\n  title = {Pisanje rada},\n  year = {2019},\n  publisher = {Naklada},\n  address = {Zagreb}\n}`;
const ok = (body: unknown) => ({ ok: true, status: 200, body });

function mount(call: LiteratureCall, editable = true) {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(h(LiteratureIo, { assignmentId: "a-1", editable, call })));
  return host;
}
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const button = (host: HTMLElement, label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === label) as HTMLButtonElement;
async function choose(host: HTMLElement, name: string, text: string) {
  const input = host.querySelector("input[type=file]") as HTMLInputElement;
  const file = new File([text], name, { type: "text/plain" });
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  await flush();
}

it("shows a preview first and imports only on the button, then reports the whole answer", async () => {
  const call = vi.fn(async () => ok({ imported: [{}], duplicates: [], rejected: [{ index: 1, reason: "missing_author" }] })) as unknown as LiteratureCall & ReturnType<typeof vi.fn>;
  const host = mount(call);
  expect(button(host, t.run).disabled).toBe(true);
  await choose(host, "popis.bib", BIB);
  expect(host.textContent).toContain(t.previewHeading(1));
  expect(host.textContent).toContain("Pisanje rada");
  expect(call).not.toHaveBeenCalled();
  await act(async () => { button(host, t.run).click(); });
  await flush();
  expect(call).toHaveBeenCalledWith("student.work-sources.import.post", { params: { assignmentId: "a-1" }, query: undefined, body: { format: "bibtex", text: BIB } });
  expect(host.textContent).toContain(t.done(1, 0));
  expect(host.textContent).toContain(t.rejectedRow(2, t.reasons.missing_author));
});

it("does not allow the import of a file without records and says so", async () => {
  const call = vi.fn() as unknown as LiteratureCall;
  const host = mount(call);
  await choose(host, "prazno.bib", "ništa");
  expect(host.textContent).toContain(t.previewEmpty);
  expect(button(host, t.run).disabled).toBe(true);
});

it("shows a server failure as an alert and keeps the file for another try", async () => {
  const call = vi.fn(async () => ({ ok: false, status: 503 })) as unknown as LiteratureCall;
  const host = mount(call);
  await choose(host, "popis.bib", BIB);
  await act(async () => { button(host, t.run).click(); });
  await flush();
  expect(host.querySelector("[role=alert]")?.textContent).toBe(t.errors.unavailable);
  expect(button(host, t.run).disabled).toBe(false);
});

it("offers no import on a work that cannot be changed, but keeps the export", () => {
  const host = mount(vi.fn() as unknown as LiteratureCall, false);
  expect(host.querySelector("input[type=file]")).toBeNull();
  expect(host.textContent).toContain(t.readOnly);
  expect(button(host, t.exportAs("RIS"))).toBeTruthy();
});

it("exports as a file and reports an empty list or a missing work honestly", async () => {
  const create = vi.fn(() => "blob:x");
  (URL as unknown as { createObjectURL: unknown }).createObjectURL = create;
  (URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = vi.fn();
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const answers = [ok({ format: "ris", fileName: "literatura", count: 3, text: "TY  - BOOK" }), ok({ format: "ris", fileName: "literatura", count: 0, text: "" }), { ok: false, status: 404 }];
  const call = vi.fn(async () => answers.shift()!) as unknown as LiteratureCall;
  const host = mount(call);
  await act(async () => { button(host, t.exportAs("RIS")).click(); });
  await flush();
  expect(click).toHaveBeenCalledTimes(1);
  expect(host.textContent).toContain(t.exported(3, "literatura.ris"));
  await act(async () => { button(host, t.exportAs("RIS")).click(); });
  await flush();
  expect(click).toHaveBeenCalledTimes(1);
  expect(host.textContent).toContain(t.exportEmpty);
  await act(async () => { button(host, t.exportAs("BibTeX")).click(); });
  await flush();
  expect(host.querySelector("[role=alert]")?.textContent).toBe(t.errors.notFound);
  click.mockRestore();
});

it("imports a one-line BibTeX entry and never the file read before the current one", async () => {
  const call = vi.fn(async () => ok({ imported: [{}], duplicates: [], rejected: [] })) as unknown as LiteratureCall & ReturnType<typeof vi.fn>;
  const host = mount(call);
  const one = "@book{k1, author = {Kovač, Ana}, title = {Pisanje rada}, year = {2019}, publisher = {Naklada}, address = {Zagreb}}";
  await choose(host, "a.bib", BIB);
  // File B is chosen while its text is still being read: A must not stay importable.
  const input = host.querySelector("input[type=file]") as HTMLInputElement;
  let release: (v: string) => void = () => {};
  const slow = { name: "b.bib", text: () => new Promise<string>((r) => { release = r; }) } as unknown as File;
  Object.defineProperty(input, "files", { value: [slow], configurable: true });
  await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  expect(button(host, t.run).disabled).toBe(true);
  await act(async () => { release(one); });
  await flush();
  expect(host.textContent).toContain("Pisanje rada — Kovač, Ana, 2019");
  await act(async () => { button(host, t.run).click(); });
  await flush();
  expect(call).toHaveBeenCalledTimes(1);
  expect(call).toHaveBeenCalledWith("student.work-sources.import.post", expect.objectContaining({ body: { format: "bibtex", text: one } }));
});
