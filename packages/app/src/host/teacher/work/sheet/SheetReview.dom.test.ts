// @vitest-environment jsdom
// WEB-V14-SHEET-SUBMIT: the teacher's branch by kind in jsdom with a recorded read. Invented cells only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createSheetDocument } from "../../../../../../editor-core/src/sheet/index.ts";
import type { SheetRead } from "./read.ts";

const signIn = vi.hoisted(() => vi.fn());
vi.mock("../../../context", () => ({ useHost: () => ({ base: "/aplikacija" }) }));
vi.mock("../../../../../../../src/client/api.ts", () => ({ goToSignIn: signIn, createApi: () => vi.fn(), SERVER_PREFIX: "/api/v1/", browserTransport: vi.fn() }));
const { SheetOrWork } = await import("./SheetReview.tsx");

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const doc = () => { const d = createSheetDocument({ id: "s1", name: "List1" }); d.sheets[0]!.cells = { A1: { value: "Uvod" } }; return d; };

describe("SheetOrWork", () => {
  let root: Root;
  let host: HTMLDivElement;
  beforeEach(() => { signIn.mockReset(); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
  afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; });
  const mount = async (read: () => Promise<SheetRead>) => {
    await act(async () => { root.render(h(SheetOrWork, { documentId: "doc-1", path: "/nastavnik/rad/doc-1", fallback: h("p", null, "TEKSTNA STRANICA"), read })); });
  };

  it("plays only listed revisions and keeps the grid read-only", async () => {
    vi.useFakeTimers();
    const reader = await import("./read.ts");
    const revision = vi.spyOn(reader, "readSheetRevision").mockResolvedValue({ kind: "sheet", revision: 1, document: doc() });
    try {
      await mount(async () => ({ kind: "sheet", revision: 7, revisions: [1, 7], document: doc() }));
      await act(async () => { [...host.querySelectorAll("button")].find(b => b.textContent === "Reproduciraj revizije")!.click(); });
      expect(revision).toHaveBeenCalledWith("doc-1", 1);
      expect(host.textContent).toContain("Prikazana revizija: 1");
      await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
      expect(host.textContent).toContain("Prikazana revizija: 7");
      expect(host.querySelector("[aria-readonly=true]")).not.toBeNull();
      expect(revision).toHaveBeenCalledTimes(1);
    } finally { revision.mockRestore(); vi.useRealTimers(); }
  });

  it("waits for the selected revision, and manual selection cancels playback and ignores late reads", async () => {
    vi.useFakeTimers();
    const reader = await import("./read.ts");
    let finish!: (value: SheetRead) => void;
    const pending = new Promise<SheetRead>(resolve => { finish = resolve; });
    const read = vi.spyOn(reader, "readSheetRevision").mockReturnValue(pending);
    try {
      await mount(async () => ({kind: "sheet", revision: 7, revisions: [1, 4, 7], document: doc()}));
      await act(async () => { [...host.querySelectorAll("button")].find(b => b.textContent === "Reproduciraj revizije")!.click(); });
      await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
      expect(read).toHaveBeenCalledTimes(1);
      expect(read).toHaveBeenCalledWith("doc-1", 1);
      const select = host.querySelector("select")!;
      act(() => { select.value = "7"; select.dispatchEvent(new Event("change", { bubbles: true })); });
      await act(async () => { finish({kind: "sheet", revision: 1, document: doc()}); });
      await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
      expect(host.textContent).toContain("Prikazana revizija: 7");
      expect(read).toHaveBeenCalledTimes(1);
    } finally { read.mockRestore(); vi.useRealTimers(); }
  });

  it("keeps the existing page for another kind, somebody else's work (404) and 401 (which shows its own state)", async () => {
    for (const kind of ["text", "unknown", "notFound", "signedOut"] as const) { await mount(async () => ({ kind })); expect(host.textContent).toBe("TEKSTNA STRANICA"); }
    expect(signIn).toHaveBeenCalled();
  });
  it("does not hold another work back while the kind is still being read", async () => {
    await mount((() => new Promise(() => {})) as never);
    expect(host.textContent).toBe("TEKSTNA STRANICA");
  });
  it("shows the milestone review beside the grid, and not beside a text work (WEB#1360)", async () => {
    const mountBelow = async (read: () => Promise<SheetRead>) => {
      await act(async () => { root.render(h(SheetOrWork, { documentId: "doc-1", path: "/nastavnik/rad/doc-1", fallback: h("p", null, "TEKSTNA STRANICA"), below: h("p", null, "ETAPE ZA PREGLED"), read })); });
    };
    await mountBelow(async () => ({ kind: "sheet", revision: 3, document: doc() }));
    expect(host.textContent).toContain("ETAPE ZA PREGLED");
    await mountBelow(async () => ({ kind: "text" }));
    expect(host.textContent).toBe("TEKSTNA STRANICA");
  });
  it("tells what stands below exactly the revision on screen, and none while it is not there (ARH-C2)", async () => {
    const reader = await import("./read.ts");
    let finish!: (value: SheetRead) => void;
    const revision = vi.spyOn(reader, "readSheetRevision").mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    try {
      await act(async () => { root.render(h(SheetOrWork, { documentId: "doc-1", path: "/nastavnik/rad/doc-1", fallback: h("p", null, "TEKSTNA STRANICA"),
        below: (shown: number | null) => h("output", { id: "below" }, String(shown)),
        read: async (): Promise<SheetRead> => ({ kind: "sheet", revision: 7, revisions: [1, 4, 7], document: doc() }) })); });
      const below = () => host.querySelector("#below")?.textContent;
      const pick = (value: string) => act(async () => {
        const select = host.querySelector("select")!;
        select.value = value; select.dispatchEvent(new Event("change", { bubbles: true }));
      });
      expect(below()).toBe("7");
      await pick("1");
      expect(below()).toBe("null");
      await act(async () => { finish({ kind: "sheet", revision: 1, document: doc() }); });
      expect(below()).toBe("1");
      revision.mockResolvedValueOnce({ kind: "unavailable" } as SheetRead);
      await pick("4");
      expect(below()).toBe("null");
    } finally { revision.mockRestore(); }
  });
  it("opens the grid read only for a spreadsheet work", async () => {
    await mount(async () => ({ kind: "sheet", revision: 3, document: doc() }));
    expect(host.textContent).toContain("Tablica se samo čita.");
    expect(host.textContent).toContain("Prikazana revizija: 3");
    expect(host.textContent).toContain("Uvod");
    expect(host.querySelector("[aria-readonly=true]")).not.toBeNull();
    expect(host.textContent).not.toContain("TEKSTNA STRANICA");
  });
  it("a failed or invalid read is an error screen, never an empty sheet and never the text page", async () => {
    for (const kind of ["unavailable", "invalid"] as const) {
      await mount(async () => ({ kind }));
      expect(host.textContent).toContain("Tablica nije dostupna");
      expect(host.textContent).not.toContain("TEKSTNA STRANICA");
    }
  });
});
