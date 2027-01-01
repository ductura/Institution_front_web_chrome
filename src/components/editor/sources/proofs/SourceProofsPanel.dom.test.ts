// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi, beforeAll } from "vitest";

import type { PdfPage, PdfPages } from "./pdf-pages";
import type { ProofDialogProps } from "./ProofDialog";
import { SourceProofsPanel } from "./SourceProofsPanel";
import { preloadLazyParts } from "../../../../../packages/app/src/host/lazy-part";

// The windows below are loaded apart from the editor; here they are drawn at once.
beforeAll(preloadLazyParts);

// Observe the real panel's state without drawing a canvas. In particular, page()
// can resolve while React is still batching the loading state.
let dialog: ProofDialogProps;
vi.mock("./ProofDialog", () => ({
  ProofDialog: (props: ProofDialogProps) => { dialog = props; return null; },
}));

const source = { id: "00000001-aaaa-4bbb-8ccc-ddddeeeeffff", label: "Oglednić (2021)" };
const shown = (width: number): PdfPage => ({ picture: { width, height: 100, draw: () => {} }, runs: [] });

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

async function open(page: PdfPages["page"]) {
  await act(async () => root.render(createElement(SourceProofsPanel, {
    sources: [source], editable: true, citations: [],
    deps: {
      assignmentId: "demo", list: async () => ({ kind: "ok" as const, proofs: [] }),
      picture: async () => null, upload: async () => { throw new Error("unexpected upload"); },
      openPdf: async () => ({ count: 2, page, text: async () => [], close: async () => {} }),
    },
  })));
  const input = host.querySelector<HTMLInputElement>('input[accept^="application/pdf"]')!;
  const file = { type: "application/pdf", arrayBuffer: async () => new ArrayBuffer(0) };
  Object.defineProperty(input, "files", { value: [file] });
  await act(async () => {
    Array.from(host.querySelectorAll("button")).find((button) => button.textContent === "PDF")!.click();
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

describe("source PDF page requests", () => {
  it("accepts a first page that finishes before the loading state renders", async () => {
    await open(async () => shown(100));
    expect(dialog.state?.pdf).toMatchObject({ page: 1, loading: false });
    expect(dialog.state?.picture?.width).toBe(100);
  });

  it.each(["success", "failure"])("ignores an earlier %s after the same page is requested again", async (outcome) => {
    let finish!: () => void;
    const pending = new Promise<PdfPage>((resolve, reject) => {
      finish = () => outcome === "success" ? resolve(shown(200)) : reject(new Error("obsolete"));
    });
    let requests = 0;
    await open(async () => ++requests === 1 ? pending : shown(300));
    expect(dialog.state?.pdf?.loading).toBe(true);
    await act(async () => { dialog.onPdfPage!(1); });
    expect(dialog.state?.picture?.width).toBe(300);
    const latest = dialog.state;
    await act(async () => finish());
    expect(dialog.state).toBe(latest);
  });
});
