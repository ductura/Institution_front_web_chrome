// @vitest-environment jsdom
// ED-CIJELI (B90): the notebook of sources mounts in the left panel only for a document that holds sources.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NotebookMount } from "./LeftSectionsHost";

type Props = { sources: unknown[]; canInsert: boolean; supported: boolean };
const seen: Props[] = [];
let fake: unknown = null;
let signedOut = false;

vi.mock("@/components/editor/LocalDocument", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useLocalEditor: () => fake,
  useLocalSignedOut: () => signedOut,
  useLocalUnconfirmed: () => ({ unconfirmed: false, now: () => false, edits: () => 0 }),
}));
vi.mock("@/components/editor/citations/citation-document", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  citationRange: (state: { cursor?: boolean }) => (state.cursor ? { from: 1, to: 1 } : null),
}));
vi.mock("../source-notebook/SourceNotebookHost", () => ({
  SourceNotebookHost: (props: Props) => { seen.push(props); return null; },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement | null = null;
afterEach(() => { host?.remove(); host = null; seen.length = 0; fake = null; signedOut = false; });

const editorOf = (attrs: Record<string, unknown>, opts: { isEditable?: boolean; cursor?: boolean } = {}) => ({
  isDestroyed: false, isEditable: opts.isEditable ?? true, on() {}, off() {},
  state: { doc: { attrs }, cursor: opts.cursor ?? true },
});

async function mount() {
  host = document.createElement("div");
  document.body.append(host);
  await act(async () => { createRoot(host!).render(createElement(NotebookMount, { documentId: "d1" })); });
}

describe("NotebookMount", () => {
  it("renders nothing while there is no editor", async () => {
    await mount();
    expect(seen).toHaveLength(0);
  });
  it("reports an unsupported schema (no sources attribute) honestly", async () => {
    fake = editorOf({});
    await mount();
    expect(seen.at(-1)).toMatchObject({ supported: false, canInsert: true, sources: [] });
  });
  it("passes supported and canInsert for an editable document with a cursor", async () => {
    fake = editorOf({ sources: [] });
    await mount();
    expect(seen.at(-1)).toMatchObject({ supported: true, canInsert: true });
  });
  it("unmounts the notebook once the session has ended", async () => {
    fake = editorOf({ sources: [] });
    signedOut = true;
    await mount();
    expect(seen).toHaveLength(0);
  });
  it("does not allow inserting into a closed document or without a cursor place", async () => {
    fake = editorOf({ sources: [] }, { isEditable: false });
    await mount();
    expect(seen.at(-1)).toMatchObject({ supported: true, canInsert: false });
    seen.length = 0; host?.remove();
    fake = editorOf({ sources: [] }, { cursor: false });
    await mount();
    expect(seen.at(-1)).toMatchObject({ canInsert: false });
  });
});
