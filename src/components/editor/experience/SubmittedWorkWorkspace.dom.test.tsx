// @vitest-environment jsdom
// The shared frame reads the exact submitted snapshot without opening a writing session.
import type { Editor } from "@tiptap/core";
import { act, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  calls: [] as Array<{ operation: string; input: unknown }>,
  answer: null as unknown,
}));
vi.mock("../../../client/api.ts", async (original) => ({
  ...(await original<object>()),
  createApi: () => async (operation: string, input: unknown) => {
    api.calls.push({ operation, input });
    return operation === "work.version.get" ? api.answer : { ok: false, status: 404, code: "not_found" };
  },
}));

import { SubmittedWorkWorkspace } from "../../../../packages/app/src/host/student/submission/SubmittedWorkWorkspace";
import { ShellView } from "../../../../packages/app/src/host/editor/shell/ShellView";
import { WorkspaceTopBarView } from "../WorkspaceTopBar";
import { useWorkspaceEditor } from "./WorkspaceDocument";
import { WORK_EXPERIENCE_MODES, type WorkMode } from "./work-experience";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ASSIGNMENT = "11111111-1111-4111-8111-111111111111";
const RECEIPT = { documentId: "izmisljeni-predani-rad", revision: 7 };
const SECOND_HEADING = "33333333-3333-4333-8333-333333333333";
const DOCUMENT = {
  schemaVersion: 1,
  nodes: [
    { type: "heading", id: "11111111-1111-4111-8111-111111111112", level: 2, children: [{ type: "text", text: "Ogledni uvod", marks: [] }] },
    { type: "paragraph", id: "22222222-2222-4222-8222-222222222222", children: [{ type: "text", text: "Sačuvani prvi odlomak.", marks: [] }] },
    { type: "heading", id: SECOND_HEADING, level: 2, children: [{ type: "text", text: "Ogledni zaključak", marks: [] }] },
    { type: "paragraph", id: "44444444-4444-4444-8444-444444444444", children: [{ type: "text", text: "Sačuvani završni odlomak.", marks: ["bold"] }] },
  ],
};

let width = 1440;
let root: Root | null = null;
let host: HTMLDivElement;
let snapshot: Editor | null = null;
const openJournal = vi.fn(() => { throw new Error("A submitted workspace must not open IndexedDB"); });

function SnapshotProbe() {
  const editor = useWorkspaceEditor();
  useEffect(() => { snapshot = editor; }, [editor]);
  return null;
}

beforeEach(() => {
  width = 1440;
  api.calls.length = 0;
  api.answer = { ok: true, status: 200, body: { revision: RECEIPT.revision, document: JSON.stringify(DOCUMENT) } };
  openJournal.mockClear();
  vi.stubGlobal("indexedDB", { open: openJournal });
  window.matchMedia = ((query: string) => {
    const max = /max-width:\s*(\d+)px/.exec(query);
    return { matches: max !== null && width <= Number(max[1]), media: query, addEventListener() {}, removeEventListener() {},
      addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false };
  }) as typeof window.matchMedia;
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute("open"); };
  // jsdom does not lay out a selection; the real editor can still move it in its immutable document.
  Range.prototype.getBoundingClientRect ??= () => new DOMRect();
  Range.prototype.getClientRects ??= () => [] as unknown as DOMRectList;
  HTMLElement.prototype.scrollIntoView ??= () => {};
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  snapshot = null;
  document.body.innerHTML = "";
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function mount(revision = RECEIPT.revision) {
  await act(async () => root!.render(<SubmittedWorkWorkspace
    assignmentId={ASSIGNMENT} documentId={RECEIPT.documentId} revision={revision}
    base="/aplikacija" title="Ogledni predani rad" byline={{ kind: "Esej", institution: "Ogledni fakultet" }}
    header={<ShellView editable={false} historyAvailable={false}>
      <WorkspaceTopBarView assignmentId={ASSIGNMENT} base="/aplikacija" title="Ogledni predani rad"
        readOnly online theme="dark" onTheme={() => {}} />
      <SnapshotProbe />
    </ShellView>}
    status={(words) => <footer>Predano, samo za čitanje{words !== null && ` · Riječi: ${words}`}</footer>} banner={<p>Potvrđena predaja</p>}
    rightSections={{ commentsAvailable: false, comments: <p>Nema komentara.</p>, review: <p>Potvrđena uputa.</p> }}
  />));
  for (let n = 0; n < 30 && snapshot === null && !host.textContent?.includes("trenutačno ne može pročitati"); n += 1) {
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
  }
  return host;
}

function mode(id: WorkMode) {
  const label = WORK_EXPERIENCE_MODES.find((entry) => entry.id === id)!.label;
  return [...host.querySelectorAll<HTMLButtonElement>("[data-one-bar] nav button")].find((button) => button.textContent === label)!;
}

function expectNoWriting() {
  expect(host.querySelector('[contenteditable="true"], [contenteditable="plaintext-only"]')).toBeNull();
  expect(openJournal).not.toHaveBeenCalled();
  // Reads only: the facts column asks the read-only process summary, which the API names with .post.
  const READS = new Set(["projection.process-summary.post"]);
  expect(api.calls.every(({ operation }) => operation.endsWith(".get") || READS.has(operation))).toBe(true);
}

describe("SubmittedWorkWorkspace", () => {
  it("drops the previous preview and paper while a new receipt is loading", async () => {
    await mount();
    const button = () => host.querySelector<HTMLButtonElement>("[data-mentor-switch]")!;
    act(() => button().click());
    expect(button().getAttribute("aria-pressed")).toBe("true");
    api.answer = new Promise(() => {});
    await mount(RECEIPT.revision + 1);
    expect(button().disabled).toBe(true);
    expect(button().hasAttribute("aria-pressed")).toBe(false);
    expect(host.querySelector("[data-submitted-editor]")).toBeNull();
    expect(host.querySelector("[data-submitted-word-count]")).toBeNull();
    expectNoWriting();
  });

  it("uses the receipt revision in the shared outline and moves through its headings without changing the document", async () => {
    await mount();
    expect(api.calls.filter(({ operation }) => operation === "work.version.get")).toEqual([
      { operation: "work.version.get", input: { params: { documentId: RECEIPT.documentId, revision: "7" }, query: {}, body: undefined } },
    ]);
    expect(host.querySelector("[data-work-experience]")).not.toBeNull();
    expect(host.querySelector("[data-submitted-bar]")).toBeNull();
    expect(host.querySelector("footer")?.textContent).toContain("Riječi: 10");
    expect(host.querySelector('[data-submitted-editor] [contenteditable="false"]')).not.toBeNull();
    expect(snapshot?.isEditable).toBe(false);
    const before = snapshot!.state.doc.toJSON();
    const headings = [...host.querySelectorAll<HTMLButtonElement>("aside .outline__link")];
    expect(headings.map((button) => button.textContent)).toEqual(expect.arrayContaining([
      expect.stringContaining("Ogledni uvod"), expect.stringContaining("Ogledni zaključak"),
    ]));
    await act(async () => { headings.find((button) => button.textContent?.includes("Ogledni zaključak"))!.click(); });
    expect(snapshot!.state.selection.$from.parent.attrs.nodeId).toBe(SECOND_HEADING);
    expect(snapshot!.state.doc.toJSON()).toEqual(before);
    expect(mode("write").disabled).toBe(true);
    expect(mode("read").disabled).toBe(false);
    expect(mode("read").getAttribute("aria-current")).toBe("page");
    await act(async () => { mode("check").click(); });
    expect(mode("check").getAttribute("aria-current")).toBe("page");
    await act(async () => { mode("read").click(); });
    expect(mode("read").getAttribute("aria-current")).toBe("page");
    expectNoWriting();
  });

  it("shows how the work came about only here, on the submitted work: the facts column reads the summary of the submitted document", async () => {
    await mount();
    expect(host.querySelector("section[aria-label='Činjenice o radu']")).not.toBeNull();
    expect(api.calls.filter(({ operation }) => operation === "projection.process-summary.post").map(({ input }) => input))
      .toEqual([{ params: undefined, query: undefined, body: { documentId: RECEIPT.documentId } }]);
    expectNoWriting();
  });

  it("keeps the mobile contents drawer and Čitaj dock working on the immutable submitted text", async () => {
    width = 390;
    await mount();
    const read = host.querySelector<HTMLButtonElement>('[data-student-dock=""] [data-dock="write"]')!;
    expect(read.textContent).toBe("Čitaj");
    await act(async () => { host.querySelector<HTMLButtonElement>('[data-student-dock=""] [data-dock="contents"]')!.click(); });
    const drawer = document.querySelector<HTMLDialogElement>("dialog[open]")!;
    expect(drawer).not.toBeNull();
    expect(drawer.textContent).toContain("Ogledni uvod");
    expect(drawer.textContent).toContain("Ogledni zaključak");
    expect(drawer.querySelector("[data-submitted-word-count]")?.textContent).toBe("Riječi: 10");
    const backToText = drawer.querySelector<HTMLButtonElement>('[data-student-dock="sheet"] [data-dock="write"]')!;
    expect(backToText.textContent).toBe("Čitaj");
    await act(async () => { backToText.click(); });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(document.querySelector("dialog[open]")).toBeNull();
    expect(document.activeElement?.getAttribute("aria-readonly")).toBe("true");
    expectNoWriting();
  });

  it("keeps the submitted word count when only the plain snapshot renderer can read the legacy text", async () => {
    api.answer = { ok: true, status: 200, body: { revision: RECEIPT.revision, document: JSON.stringify({ schemaVersion: 1,
      nodes: [{ type: "paragraph", id: "legacy-paragraph", children: [{ type: "text", text: "Sačuvani tekst bez potpunih oznaka.", marks: [] }] }] }) } };
    await mount();
    expect(host.querySelector("[data-submitted-editor]")).toBeNull();
    expect(host.querySelector("[data-submitted-text]")?.textContent).toContain("Sačuvani tekst bez potpunih oznaka.");
    expect(host.querySelector("footer")?.textContent).toContain("Riječi: 5");
    expectNoWriting();
  });

  it("keeps the shared frame locked and reports an unavailable submitted revision without creating a replacement", async () => {
    api.answer = { ok: false, status: 503, code: "unavailable" };
    await mount();
    expect(host.textContent).toContain("Predani tekst se trenutačno ne može pročitati.");
    expect(host.querySelector("[data-work-experience]")).not.toBeNull();
    expect(host.querySelector("[data-submitted-editor]")).toBeNull();
    expect(host.querySelector("aside .outline__link")).toBeNull();
    expect(snapshot).toBeNull();
    expect(host.querySelector("footer")?.textContent).not.toContain("Riječi:");
    expect(mode("write").disabled).toBe(true);
    expectNoWriting();
  });
});
