// @vitest-environment jsdom
// PIL-D7-POVIJEST: one version's text in "Povijest rada", only for reading.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { restoreMessages } from "../../student/document-history/restore/messages.hr";
import { fakeBlock, fakeDocument, fakeTimeMachinePort } from "../../student/time-machine/fake-port";
import type { TimeMachinePort } from "../../student/time-machine/model";
import { workHistoryHr as t } from "./messages.hr";
import { WorkHistoryDialog } from "./WorkHistoryDialog";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.open = false; };
const roots: Root[] = [];
afterEach(() => {
  act(() => { roots.splice(0).forEach((root) => root.unmount()); });
  document.body.replaceChildren();
});

async function mount(port: TimeMachinePort) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => { root.render(createElement(WorkHistoryDialog, { open: true, onClose: () => undefined, documentId: "rad-1", replayHref: "/r", port, onCompare: () => undefined })); });
  return host;
}
const withVersion = (version: TimeMachinePort["version"]): TimeMachinePort => ({ ...fakeTimeMachinePort(), version });
const button = (el: HTMLElement, name: string) => [...el.querySelectorAll("button")].find((b) => b.textContent!.startsWith(name))!;
const click = async (el: HTMLElement, name: string) => { await act(async () => { button(el, name).click(); }); };

describe("a version's text", () => {
  it("is only for reading and stands outside every live region", async () => {
    const el = await mount(fakeTimeMachinePort());
    await click(el, "Predaja 1");
    const article = el.querySelector("[role=document]")!;
    expect(article.textContent).toContain("Ogledni odlomak verzije 2.");
    expect(article.getAttribute("aria-label")).toBe(t.readOnly("Predaja 1"));
    expect(el.querySelectorAll("input, textarea, select, [contenteditable]")).toHaveLength(0);
    expect(article.closest("[role=status], [aria-live]")).toBeNull();
    expect(el.querySelectorAll("[aria-live] [role=alert], [aria-live] [role=status], [role=status] [role=alert], [role=status] [role=status]")).toHaveLength(0);
  });

  it.each([
    ["the server does not give it", async () => ({ kind: "unavailable" as const }), t.textFailed],
    ["the read throws", async () => { throw new Error("offline"); }, t.textFailed],
    ["the read needs a sign-in", async () => ({ kind: "signedOut" as const }), t.signedOut],
    ["it is not a document", async (_id: string, revision: number) => ({ kind: "ready" as const, revision, document: "{\"nodes\": 5}" }), t.unreadable],
  ])("is never shown in part when %s", async (_, read, said) => {
    const el = await mount(withVersion(read));
    await click(el, "Verzija 3");
    expect(el.querySelector("[role=alert]")?.textContent).toBe(said);
    expect(el.querySelector("article, [role=document], [data-version-text]")).toBeNull();
  });

  it("is never replaced by an answer that arrives late for a version opened before it", async () => {
    const waiting = new Map<number, (read: Awaited<ReturnType<TimeMachinePort["version"]>>) => void>();
    const el = await mount(withVersion((_id, revision) => new Promise((resolve) => { waiting.set(revision, resolve); })));
    const doc = (revision: number) => ({ kind: "ready" as const, revision, document: fakeDocument([fakeBlock(1, `Tekst ${revision}`)]) });
    await click(el, "Verzija 3");
    await click(el, t.back);
    await click(el, "Verzija 1");
    await act(async () => { waiting.get(1)!(doc(1)); });
    await act(async () => { waiting.get(3)!(doc(3)); });
    expect(el.querySelector("[data-version-text]")!.getAttribute("data-version-text")).toBe("1");
    expect(el.textContent).toContain("Tekst 1");
    expect(el.textContent).not.toContain("Tekst 3");
  });

  it("draws the version's headings as the editor does and reads them a level lower, under the title of the window", async () => {
    const document = fakeDocument(["Prvi", "Drugi", "Treći"].map((text, i) => fakeBlock(i + 1, text, i + 1)));
    const el = await mount(withVersion(async (_id, revision) => ({ kind: "ready", revision, document })));
    await click(el, "Verzija 3");
    expect([...el.querySelectorAll("[role=document] :is(h1, h2, h3, h4, h5)")].map((h) => `${h.tagName}:${h.getAttribute("aria-level")}:${h.textContent}`)).toEqual(["H1:2:Prvi", "H2:3:Drugi", "H3:4:Treći"]);
  });

  it("stands on the editor's sheet, and a version without text says so instead", async () => {
    const el = await mount(fakeTimeMachinePort());
    await click(el, "Verzija 3");
    expect(el.querySelector("[data-version-text='3'] article.sheet[data-sheet-theme] [data-node-id]")).not.toBeNull();
    const empty = await mount(withVersion(async (_id, revision) => ({ kind: "ready", revision, document: fakeDocument([fakeBlock(1, "")]) })));
    await click(empty, "Verzija 3");
    expect(empty.querySelector("[data-version-text='3']")?.textContent).toBe(t.blank);
  });
});

describe("the list", () => {
  it("shows a recorded restore on its row, also after the window is opened again", async () => {
    const port = fakeTimeMachinePort([{ kind: "checkpoint", revision: 4, savedMinute: "2026-11-20T08:30:00.000Z", restoredFromRevision: 1 }]);
    for (let opened = 0; opened < 2; opened += 1) {
      const el = await mount(port);
      expect(el.querySelector("li small")?.textContent).toBe(`${t.day("2026-11-20T08:30:00.000Z")}, ${restoreMessages.restoredFrom(1)}`);
      document.body.replaceChildren();
    }
  });

  it("names older versions only when the server holds more than one page, and offers none after a sign-out", async () => {
    expect((await mount(fakeTimeMachinePort())).querySelector("[data-older-versions]")).toBeNull();
    const versions = vi.fn(async () => ({ kind: "signedOut" as const }));
    const out = await mount({ ...fakeTimeMachinePort(), versions });
    expect(out.querySelector("[role=alert]")?.textContent).toBe(t.signedOut);
    expect(out.querySelectorAll("li")).toHaveLength(0);
  });
});
