// @vitest-environment jsdom
import { act, createElement, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { beforeAll, expect, it, vi } from "vitest";
import type { SlideBlock, SlidesDocument } from "../../../../../editor-core/src/slides/model";
import { SlidesWork } from "./SlidesWork";
import { slidesSyncText } from "../sync/messages.hr";

const offer = vi.fn(), resolve = vi.fn();
vi.mock("../sync/use-slides-session", () => ({
  useSlidesSession: () => ({ phase: "ready", snapshot: { undelivered: true }, offer, resolve }),
}));
vi.mock("../../../../../../src/components/editor/EditorPage", () => ({ default: ({ children }: { children: ReactNode }) => children }));
vi.mock("./SlideEditor", () => ({ SlideEditor: () => null }));
vi.mock("../export/SlidesExport", () => ({ default: () => null }));
vi.mock("../../shared/revision-playback/SavedVersions", () => ({ SavedVersions: () => null }));

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };
});

const deck = (block: SlideBlock): SlidesDocument => ({
  documentKind: "slides", schemaVersion: 1, slides: [{ id: "slide", layout: "titleContent", blocks: [block] }],
});
const common = { id: "block", slot: "body" as const };
it("distinguishes heading, paragraph and list entries with identical flattened text before any decision", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const mine = deck({ ...common, type: "heading", text: "A" });
  const server = deck({ ...common, type: "paragraph", text: "A" });
  mine.slides[0]!.blocks.push({ ...common, id: "list", type: "list", items: ["A", "B"] });
  server.slides[0]!.blocks.push({ ...common, id: "list", type: "list", items: ["A • B"] });
  offer.mockResolvedValue({ mine, server, revision: 0, head: null });
  try {
    await act(async () => root.render(createElement(SlidesWork, { unreadable: false, assignmentId: "work", course: null,
      title: null, topBar: null, length: undefined, onRetry: vi.fn() })));
    expect(offer).not.toHaveBeenCalled();
    await act(async () => host.querySelector<HTMLButtonElement>(".editor-conflict")!.click());
    expect(document.body.textContent).not.toContain(slidesSyncText.undelivered.equal);
    expect(document.querySelector("ins")?.textContent).toContain("Naslov");
    expect(document.querySelector("del")?.textContent).toContain("Odlomak");
    expect(document.querySelector("ins")?.textContent).toContain("1. A\n2. B");
    expect(document.querySelector("del")?.textContent).toContain("1. A • B");
    expect(resolve).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
