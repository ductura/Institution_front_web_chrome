// @vitest-environment jsdom
// §1.12 / B06: a submitted work shows the bar and the read-only text of the submitted revision; a failed read says so.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const answer: { value: unknown } = { value: null };
vi.mock("../../../../../../src/client/api.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createApi: () => async () => answer.value,
}));

import { SubmittedWork } from "./SubmittedWork";
import { submittedBlocksOf } from "./submitted-text";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const DOCUMENT = {
  nodes: [
    { type: "heading", id: "a", level: 1, children: [{ type: "text", text: "Uvod", marks: [] }] },
    { type: "paragraph", id: "b", children: [{ type: "text", text: "Obični ", marks: [] }, { type: "text", text: "podebljano", marks: ["bold"] }, { type: "text", text: "kurziv", marks: ["italic"] }] },
    { type: "bulletItem", id: "c", children: [{ type: "text", text: "Prva stavka", marks: [] }] },
    { type: "bulletItem", id: "d", children: [{ type: "text", text: "Druga stavka", marks: [] }] },
    { type: "quote", id: "e", children: [{ type: "text", text: "Navod", marks: [] }] },
  ],
};

describe("submittedBlocksOf", () => {
  it("keeps headings, bullet items, quotes and marks", () => {
    const blocks = submittedBlocksOf(DOCUMENT)!;
    expect(blocks.map((b) => b.kind)).toEqual(["heading", "paragraph", "bullet", "bullet", "quote"]);
    expect(blocks[1]!.runs.map((r) => [r.bold, r.italic])).toEqual([[false, false], [true, false], [false, true]]);
  });
  it("is null for something that is not a document", () => {
    expect(submittedBlocksOf({})).toBeNull();
  });
});

describe("SubmittedWork", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; });
  const mount = async (documentId: string | undefined, revision: number | undefined) => {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(SubmittedWork, { documentId, revision })); });
    return host;
  };

  it("draws the disabled bar and the formatted text of the submitted revision", async () => {
    answer.value = { ok: true, status: 200, body: { revision: 3, document: JSON.stringify(DOCUMENT) } };
    const host = await mount("izmisljeni-rad-0004", 3);
    const buttons = [...host.querySelectorAll('[role="toolbar"] button')] as HTMLButtonElement[];
    expect(buttons.length).toBeGreaterThan(0);
    expect(buttons.every((b) => b.disabled)).toBe(true);
    expect(host.querySelector("h2")?.textContent).toBe("Uvod");
    expect(host.querySelector("strong")?.textContent).toBe("podebljano");
    expect(host.querySelector("em")?.textContent).toBe("kurziv");
    expect(host.querySelectorAll("ul li")).toHaveLength(2);
    expect(host.querySelector("blockquote")?.textContent).toBe("Navod");
    expect(host.textContent).toContain("Riječi: ");
  });
  it("shows a parseable document in a read-only editor with the same schema", async () => {
    const valid = {
      schemaVersion: 1,
      nodes: [
        { type: "heading", id: "11111111-1111-4111-8111-111111111111", level: 1, children: [{ type: "text", text: "Uvod", marks: [] }] },
        { type: "paragraph", id: "22222222-2222-4222-8222-222222222222", children: [{ type: "text", text: "podebljano", marks: ["bold"] }] },
      ],
    };
    answer.value = { ok: true, status: 200, body: { revision: 1, document: JSON.stringify(valid) } };
    const host = await mount("izmisljeni-rad-0004", 1);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    const surface = host.querySelector('[data-submitted-editor] [contenteditable]');
    expect(surface?.getAttribute("contenteditable")).toBe("false");
    expect(host.querySelector("[data-submitted-editor] strong")?.textContent).toBe("podebljano");
    // The prototype's locked sheet keeps its heading numbers (editor.css:111): ChapterNumbers, display only.
    expect(host.querySelector("[data-submitted-editor] h1, [data-submitted-editor] h2")?.getAttribute("data-chapter-number")).toBeTruthy();
  });
  it("keeps the bar and says it waits for the server when the read fails", async () => {
    answer.value = { ok: false, status: 503, code: "unavailable" };
    const host = await mount("izmisljeni-rad-0004", 3);
    expect(host.querySelector('[role="toolbar"]')).not.toBeNull();
    expect(host.textContent).toContain("Čeka Poslužitelja: predani tekst se ne može pročitati.");
    expect(host.querySelector("article")).toBeNull();
  });
  it("does not read without a receipt", async () => {
    const host = await mount(undefined, undefined);
    expect(host.textContent).toContain("Čeka Poslužitelja");
  });
});