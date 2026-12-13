// @vitest-environment jsdom
// PROC-KT-WEB: the stage versions over a stand-in client. Invented works and texts only.
import axe from "axe-core";
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { StageVersions, WorkVersions, comparisonParts, minuteText } from "./StageVersions";
import type { Call } from "./port";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const W = "6f1d3c52-8c1a-4b7e-9d2f-0a1b2c3d4e5f";
const M1 = "7a2e4d63-9d2b-4c8f-8e3a-1b2c3d4e5f60";
const V1 = "9c4a6f85-bf4d-4ea1-8a5c-3d4e5f607182";
const V2 = "ad5b7096-c05e-4fb2-9b6d-4e5f60718293";
const V3 = "be6c81a7-d16f-4ac3-8c7e-5f6071829304";
const SHA = "b".repeat(64);
const ok = (body: unknown, status = 200) => ({ ok: true, status, body });
const version = (versionId: string, confirmedMinute: string, sharedMinute: string | null = null) => ({
  versionId, milestoneId: M1, source: "import", evidenceKind: "imported", fileFormat: "docx", rawByteLength: 900, confirmedMinute, sharedMinute,
});
type Input = { params?: Record<string, string>; query?: Record<string, string>; body?: Record<string, string> };

function server(versions: unknown[], over: Record<string, (input: Input) => unknown> = {}) {
  const table: Record<string, (input: Input) => unknown> = {
    "work.milestone-versions.get": () => ok({ versions }),
    "work.milestone-versions.post": () => ok({ versionId: V3, milestoneId: M1, fileFormat: "docx", contentSha256: SHA, content: { nodes: [
      { type: "heading", level: 1, children: [{ text: "Izmišljeni naslov" }] },
      { type: "paragraph", children: [{ text: "Izmišljeni odlomak." }] },
    ] } }, 201),
    "work.milestone-versions.cloud-source.get": () => ({ ok: false, status: 404, code: "not_found" }),
    "work.milestone-versions.confirm.post": () => ok({ versionId: V3, confirmedMinute: "2026-12-09T08:00:00.000Z" }),
    "work.milestone-versions.share.post": ({ params }) => ok({ versionId: params!.versionId, sharedMinute: "2026-12-09T08:05:00.000Z" }),
    "work.milestone-versions.compare.get": ({ query }) => ok({ from: query!.from, to: query!.to, blocks: [
      { kind: "paragraph", change: "unchanged", text: "Isti odlomak." },
      { kind: "paragraph", change: "removed", text: "Stari odlomak." },
      { kind: "paragraph", change: "added", text: "Novi odlomak." },
    ] }),
    ...over,
  };
  return vi.fn(async (id: string, input: Input) => table[id]!(input)) as unknown as Call & ReturnType<typeof vi.fn>;
}

describe("StageVersions", () => {
  let root: Root | undefined;
  beforeAll(() => {
    HTMLDialogElement.prototype.showModal ||= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close ||= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
  });
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const settle = async () => { for (let i = 0; i < 10; i += 1) await act(async () => { await Promise.resolve(); }); };
  const mount = async (call: Call, student: boolean, level?: 4 | 5) => {
    const host = document.body.appendChild(document.createElement("main"));
    root = createRoot(host);
    act(() => root!.render(h(WorkVersions, { documentId: W, call, student, children: h("ul", null, h("li", null, h(StageVersions, { milestoneId: M1, stage: "Nacrt", level }))) })));
    await settle();
    return host;
  };
  const button = (text: string) => [...document.querySelectorAll("button")].find((b) => b.textContent === text);
  const clean = async (host: HTMLElement) => {
    const result = await axe.run(host, { rules: { "color-contrast": { enabled: false } } });
    expect(result.violations.map((v) => v.id)).toEqual([]);
  };

  it("labels each version as imported from a file, with its minutes and nothing else", async () => {
    const host = await mount(server([version(V2, "2026-12-08T10:15:00.000Z", "2026-12-08T11:00:00.000Z"), version(V1, "2026-12-07T09:00:00.000Z")]), true);
    const items = [...host.querySelectorAll("li li")].map((li) => li.textContent);
    expect(items[0]).toContain("Uvezeno iz datoteke");
    expect(items[0]).toContain("Poslano na pregled 8. 12. 2026. 12:00");
    expect(items[1]).toContain("Nije poslano na pregled");
    expect(host.textContent).not.toMatch(/sumnjiv|naglo|\d+\s*%|riječi/i);
    await clean(host);
  });

  it("the teacher sees the same list without the student's buttons", async () => {
    const call = server([version(V1, "2026-12-07T09:00:00.000Z", "2026-12-07T09:10:00.000Z")]);
    const host = await mount(call, false);
    expect(host.textContent).toContain("Uvezeno iz datoteke");
    expect(button("Učitaj verziju (.docx, .odt)")).toBeUndefined();
    expect(button("Pošalji na pregled")).toBeUndefined();
    // The teacher reads the same list and the same source of each version (C-4); nothing is written.
    expect(call.mock.calls.map((c) => c[0])).toEqual(["work.milestone-versions.get", "work.milestone-versions.cloud-source.get"]);
    await clean(host);
  });

  it("its headings sit one level below the stage's heading: h5 under the student's h4, h4 under the teacher's h3", async () => {
    const list = [version(V2, "2026-12-08T10:15:00.000Z"), version(V1, "2026-12-07T09:00:00.000Z")];
    const tags = (host: HTMLElement) => [...host.querySelectorAll("h2, h3, h4, h5, h6")].map((e) => e.tagName);
    expect(tags(await mount(server(list), true))).toEqual(["H5", "H5"]);
    act(() => root?.unmount()); document.body.innerHTML = "";
    expect(tags(await mount(server(list), false, 4))).toEqual(["H4", "H4"]);
  });

  it("an empty list says so, in the student's and the teacher's words", async () => {
    expect((await mount(server([]), true)).textContent).toContain("Za ovu etapu nema verzija iz datoteke.");
    act(() => root?.unmount()); document.body.innerHTML = "";
    expect((await mount(server([]), false)).textContent).toContain("Za ovu etapu nema verzija poslanih na pregled.");
  });

  it("upload: a preview first, the version counts only after confirming", async () => {
    const call = server([]);
    const host = await mount(call, true);
    const input = host.querySelector<HTMLInputElement>("input[type=file]")!;
    expect(input.accept).toBe(".docx,.odt");
    Object.defineProperty(input, "files", { value: [new File(["x"], "izmisljeno.docx")], configurable: true });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    await settle();
    expect(document.querySelector("[data-testid=stage-version-preview]")?.textContent).toBe("Izmišljeni naslovIzmišljeni odlomak.");
    expect(call.mock.calls.some((c) => c[0] === "work.milestone-versions.confirm.post")).toBe(false);
    await act(async () => { button("Potvrdi verziju")!.click(); });
    await settle();
    expect(call.mock.calls.filter((c) => c[0] === "work.milestone-versions.confirm.post")[0]![1]).toMatchObject({ body: { contentSha256: SHA } });
    expect(host.querySelector("[role=status]")?.textContent).toBe("Verzija je spremljena na poslužitelju.");
    expect(call.mock.calls.filter((c) => c[0] === "work.milestone-versions.get")).toHaveLength(2);
  });

  it("a wrong file type is refused before anything is sent", async () => {
    const call = server([]);
    const host = await mount(call, true);
    const input = host.querySelector<HTMLInputElement>("input[type=file]")!;
    Object.defineProperty(input, "files", { value: [new File(["x"], "rad.pdf")], configurable: true });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    await settle();
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Može se učitati samo datoteka .docx ili .odt.");
    expect(call.mock.calls.map((c) => c[0])).toEqual(["work.milestone-versions.get"]);
  });

  it("sending says it cannot be taken back, then sends that one version", async () => {
    const call = server([version(V1, "2026-12-07T09:00:00.000Z")]);
    const host = await mount(call, true);
    expect(host.textContent).toContain("Slanje se ne može povući.");
    const send = document.querySelector<HTMLButtonElement>(`button[aria-label="Pošalji na pregled verziju etape Nacrt, učitanu ${minuteText("2026-12-07T09:00:00.000Z")}"]`)!;
    expect(send.textContent).toBe("Pošalji na pregled");
    await act(async () => { send.click(); });
    await settle();
    expect(call.mock.calls.find((c) => c[0] === "work.milestone-versions.share.post")![1]).toMatchObject({ params: { documentId: W, milestoneId: M1, versionId: V1 } });
    expect(host.querySelector("[role=status]")?.textContent).toBe("Verzija je poslana na pregled.");
  });

  it("compares only on a click and shows additions and removals without counts", async () => {
    const call = server([version(V2, "2026-12-08T10:15:00.000Z"), version(V1, "2026-12-07T09:00:00.000Z")]);
    const host = await mount(call, false);
    expect(call.mock.calls.some((c) => c[0] === "work.milestone-versions.compare.get")).toBe(false);
    await act(async () => { button("Usporedi")!.click(); });
    await settle();
    expect(call.mock.calls.find((c) => c[0] === "work.milestone-versions.compare.get")![1]).toMatchObject({ query: { from: V1, to: V2 } });
    expect(host.querySelector("ins")?.textContent).toContain("Novi odlomak.");
    expect(host.querySelector("del")?.textContent).toContain("Stari odlomak.");
    expect(host.textContent).not.toMatch(/\d+\s*(riječ|word|%)/i);
    await clean(host);
  });

  it("an unavailable list offers a retry", async () => {
    let n = 0;
    const call = server([], { "work.milestone-versions.get": () => (n++ === 0 ? { ok: false, status: 503, code: "x" } : ok({ versions: [] })) });
    const host = await mount(call, true);
    expect(host.querySelector("[role=alert]")?.textContent).toBe("Verzije trenutačno nisu dostupne.");
    await act(async () => { button("Pokušaj ponovno")!.click(); });
    await settle();
    expect(host.querySelector("[role=alert]")).toBeNull();
  });

  it("comparison parts keep the server's order and join blocks with a blank line", () => {
    expect(comparisonParts({ from: V1, to: V2, blocks: [
      { kind: "paragraph", change: "unchanged", text: "a" }, { kind: "paragraph", change: "added", text: "b" },
    ] } as never)).toEqual([{ kind: "same", text: "a" }, { kind: "added", text: "\n\nb" }]);
  });

  it("the switch 'Samo promijenjeno' hides unchanged paragraphs behind a count and keeps removed and added apart", async () => {
    const call = server([version(V2, "2026-12-08T10:15:00.000Z"), version(V1, "2026-12-07T09:00:00.000Z")]);
    const host = await mount(call, false);
    await act(async () => { button("Usporedi")!.click(); });
    await settle();
    const box = () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!;
    expect(box().checked).toBe(false);
    expect(host.textContent).toContain("Isti odlomak.");
    expect(host.textContent).not.toContain("nepromijenjeni odlomak");
    await act(async () => { box().click(); });
    expect(host.textContent).not.toContain("Isti odlomak.");
    expect(host.textContent).toContain("1 nepromijenjeni odlomak");
    expect(host.querySelector("del")?.textContent).toContain("Stari odlomak.");
    expect(host.querySelector("ins")?.textContent).toContain("Novi odlomak.");
    await act(async () => { box().click(); });
    expect(host.textContent).toContain("Isti odlomak.");
    await clean(host);
  });

  it("without the switch the parts are exactly as before; with it runs of unchanged blocks collapse", () => {
    const blocks = [
      { kind: "paragraph", change: "unchanged", text: "a" }, { kind: "paragraph", change: "unchanged", text: "b" },
      { kind: "paragraph", change: "removed", text: "č" }, { kind: "paragraph", change: "unchanged", text: "d" },
      { kind: "paragraph", change: "added", text: "š" },
    ];
    const comparison = { from: V1, to: V2, blocks } as never;
    expect(comparisonParts(comparison, false)).toEqual(comparisonParts(comparison));
    expect(comparisonParts(comparison, true)).toEqual([
      { kind: "same", text: "2 nepromijenjena odlomka" }, { kind: "removed", text: "\n\nč" },
      { kind: "same", text: "\n\n1 nepromijenjeni odlomak" }, { kind: "added", text: "\n\nš" },
    ]);
  });
});
