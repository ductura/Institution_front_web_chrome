// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../../editor/export/PdfPagePreview", async () => {
  const { createElement } = await import("react");
  return { PdfPagePreview: ({ onPage }: { onPage: (page: number) => void }) =>
    createElement("button", { type: "button", "data-next": "", onClick: () => onPage(2) }) };
});

import { replayEntry, replayLink } from "../replay-entry/entry";
import { submittedFileText as t } from "./messages.hr";
import SubmittedFileMap, { type FileMapDeps } from "./SubmittedFileMap";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// Invented work and text.
const P1 = "00000000-0000-4000-8000-0000000000c2";
const P2 = "00000000-0000-4000-8000-0000000000c3";
const A = "Prvi izmišljeni odlomak stoji na prvom listu predane datoteke.";
const B = "Drugi izmišljeni odlomak stoji na drugom listu predane datoteke.";
const paragraph = (id: string, text: string) => ({ type: "paragraph", id, children: [{ type: "text", text, marks: [] }] });
const DOC = JSON.stringify({ schemaVersion: 3, nodes: [paragraph(P1, A), paragraph(P2, B)] });
const close = vi.fn(async () => undefined);
const open = vi.fn(async () => ({ count: 2, text: async (n: number) => [{ str: n === 1 ? A : B }], close })) as unknown as NonNullable<FileMapDeps["open"]>;
const found = async () => ({ kind: "found", revision: 6, document: DOC }) as const;

describe("R-94: the map of the submitted file, mounted", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; vi.clearAllMocks(); });

  async function mount(deps: FileMapDeps) {
    const host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => { root?.render(h(SubmittedFileMap, { documentId: "izmisljeni-rad-7", deps,
      paragraphHref: (id: string) => replayLink("/r", "review", { kind: "paragraph", id }) })); });
    return host;
  }
  async function pick(host: HTMLElement, name = "rad.pdf", size?: number) {
    const input = host.querySelector<HTMLInputElement>("input[type=file]")!;
    const file = new File(["%PDF"], name);
    if (size !== undefined) Object.defineProperty(file, "size", { value: size });
    if (!file.arrayBuffer) file.arrayBuffer = async () => new TextEncoder().encode("%PDF").buffer as ArrayBuffer;
    Object.defineProperty(input, "files", { configurable: true, value: [file] });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); await new Promise((r) => setTimeout(r, 0)); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  }
  const links = (host: HTMLElement) => [...host.querySelectorAll("li a")].map((a) => new URL(a.getAttribute("href")!, "https://x"));

  it("does not open beside another file: no page, no paragraph, no text of the work", async () => {
    const host = await mount({ find: async () => ({ kind: "otherFile" }), open });
    await pick(host);
    expect(host.querySelector("[role=status]")!.textContent).toContain(t.otherFile);
    expect(host.querySelector("[data-next]")).toBeNull();
    expect(links(host)).toHaveLength(0);
    expect(open).not.toHaveBeenCalled();
  });
  it("beside the same file a paragraph of the shown page leads to its own replay in the submitted revision", async () => {
    const host = await mount({ find: found, open });
    expect(links(host)).toHaveLength(0);
    await pick(host);
    expect(host.textContent).toContain(t.found(6));
    const target = (url: URL) => replayEntry(url.search, "/w", "teacher").target;
    expect(links(host).map(target)).toEqual([{ kind: "paragraph", id: P1 }]);
    expect(links(host)[0]!.searchParams.get("predano")).toBe("6");
    await act(async () => { host.querySelector<HTMLButtonElement>("[data-next]")!.click(); });
    expect(host.textContent).toContain(t.onPage(2));
    expect(links(host).map(target)).toEqual([{ kind: "paragraph", id: P2 }]);
    expect(close).toHaveBeenCalledTimes(1);
  });
  it("another file picked after a match closes the map", async () => {
    let same = true;
    const host = await mount({ find: async () => (same ? found() : { kind: "otherFile" }), open });
    await pick(host);
    expect(links(host)).toHaveLength(1);
    same = false;
    await pick(host, "drugo.pdf");
    expect(links(host)).toHaveLength(0);
    expect(host.textContent).toContain(t.otherFile);
  });
  it("only the last file picked answers", async () => {
    const waiting: ((value: { kind: "otherFile" }) => void)[] = [];
    const find = vi.fn().mockImplementationOnce(() => new Promise((resolve) => { waiting.push(resolve); })).mockImplementationOnce(found);
    const host = await mount({ find, open });
    await pick(host, "prva.pdf");
    await pick(host, "druga.pdf");
    await act(async () => { waiting[0]!({ kind: "otherFile" }); await Promise.resolve(); });
    expect(links(host)).toHaveLength(1);
    expect(host.textContent).not.toContain(t.otherFile);
  });
  it("says each other outcome in words, and does not send a file that is too large", async () => {
    for (const kind of ["signedOut", "notFound", "unavailable"] as const) {
      const host = await mount({ find: async () => ({ kind }), open });
      await pick(host);
      expect(host.textContent).toContain(t[kind]);
      act(() => root?.unmount()); host.remove();
    }
    const find = vi.fn(found);
    const large = await mount({ find, open });
    await pick(large, "rad.pdf", 60 * 1024 * 1024);
    expect(large.textContent).toContain(t.tooLarge);
    expect(find).not.toHaveBeenCalled();
    act(() => root?.unmount()); large.remove();
    const broken = await mount({ find: found, open: async () => { throw new Error("not a pdf"); } });
    await pick(broken);
    expect(broken.textContent).toContain(t.notPdf);
  });
});
