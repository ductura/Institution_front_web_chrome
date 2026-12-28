// @vitest-environment jsdom
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { LeftPanel, type LeftSections } from "@/components/editor/layout-prefs/LeftPanel";
import { editorPanelLayoutsHr } from "@/lib/i18n/messages.hr";

import { WORK_HISTORY_EVENT } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { leftHr } from "./messages.hr";
import { leftSectionsFor } from "./LeftSectionsHost";

// The panel and the restore host read the open editor; here there is none, which is what they get
// before the sheet has loaded.
vi.mock("@/components/editor/LocalDocument", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useLocalEditor: () => null,
  useLocalSignedOut: () => false,
  useLocalUnconfirmed: () => ({ unconfirmed: false, now: () => false, edits: () => 0 }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement | null = null;
const roots: Root[] = [];
afterEach(() => {
  act(() => roots.splice(0).forEach(root => root.unmount()));
  vi.restoreAllMocks();
  host?.remove();
  host = null;
});

async function mount(node: ReactNode) {
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  roots.push(root);
  await act(async () => { root.render(node); });
  return host;
}

async function toggle(section: HTMLDetailsElement) {
  await act(async () => {
    const changed = new Promise(resolve => section.addEventListener("toggle", resolve, { once: true }));
    section.querySelector("summary")!.click();
    await changed;
  });
}

const historyLabel = editorPanelLayoutsHr.leftSections.history;
const groups = (el: HTMLElement) => [...el.querySelectorAll("summary")].map((s) => s.textContent);

describe("Povijest rada in the left panel", () => {
  it("leftSectionsFor gives the history only with a document id", () => {
    expect(Object.keys(leftSectionsFor("rad-1"))).not.toContain("openHistory");
    expect(Object.keys(leftSectionsFor("rad-1", ""))).not.toContain("openHistory");
    const sections = leftSectionsFor("rad-1", "dok-1");
    expect(Object.keys(sections)).toContain("openHistory");
    expect(Object.keys(sections)).toEqual(expect.arrayContaining(["requirements", "figures", "stash", "progress", "deadlines", "thread"]));
  });

  it("leftSections as a function of the work: the page's shape gives the history once the document is known", () => {
    // The shape packages/app/src/host/student/WorkEditorPage.tsx passes to EditorPageWork.
    const leftSections = ({ documentId }: { documentId: string }): LeftSections => ({ ...leftSectionsFor("rad-1", documentId), chapter: createElement("p") });
    expect(leftSections({ documentId: "dok-1" }).openHistory).toBeDefined();
    expect(leftSections({ documentId: "" }).openHistory).toBeUndefined();
  });

  it("the panel shows the history group for a caller that gives it, and no empty group for one that does not", async () => {
    const without = await mount(createElement(LeftPanel, { layout: "a", sections: { progress: createElement("p", null, "Napredak") }, settings: null, onJump: () => undefined }));
    expect(groups(without)).not.toContain(historyLabel);
    expect(without.textContent).not.toContain(historyLabel);
    expect(without.textContent).toContain(editorPanelLayoutsHr.emptyGroup);
    host?.remove();
    const withHistory = await mount(createElement(LeftPanel, { layout: "a", sections: { history: createElement("p", null, "sadržaj povijesti") }, settings: null, onJump: () => undefined }));
    expect(groups(withHistory)).toContain(historyLabel);
    const section = withHistory.querySelector<HTMLDetailsElement>('details[data-rail-section="history"]')!;
    expect(withHistory.textContent).not.toContain("sadržaj povijesti");
    await toggle(section);
    expect(withHistory.textContent).toContain("sadržaj povijesti");
  });

  it("ED-37: the footer stands under the sections in every layout and is never a group of its own", async () => {
    for (const layout of ["a", "b", "c"] as const) {
      const el = await mount(createElement(LeftPanel, { layout, sections: { footer: createElement("p", { "data-rail-foot": "" }, "1200 od 3000 do 5000 riječi") }, settings: null, onJump: () => undefined }));
      expect(el.querySelector("[data-rail-foot]")?.textContent).toBe("1200 od 3000 do 5000 riječi");
      expect(groups(el)).not.toContain("1200 od 3000 do 5000 riječi");
      host?.remove();
    }
  });

  it("the student's row opens the window in every layout and holds no part of the history itself", async () => {
    for (const layout of ["a", "b", "c"] as const) {
      const asked = vi.fn((event: Event) => event.preventDefault());
      document.addEventListener(WORK_HISTORY_EVENT, asked);
      const { openHistory } = leftSectionsFor("rad-1", "dok-1");
      const el = await mount(createElement(LeftPanel, { layout, sections: { openHistory }, settings: null, onJump: () => undefined }));
      const rows = [...el.querySelectorAll<HTMLButtonElement>('[data-rail-open="history"]')];
      expect(rows.map((row) => [row.textContent, row.getAttribute("aria-haspopup")])).toEqual([[leftHr.groups.history, "dialog"]]);
      expect(el.querySelector('[data-rail-group="history"], [data-rail-section="history"]')).toBeNull();
      await act(async () => { rows[0]!.click(); });
      expect(asked).toHaveBeenCalledTimes(1);
      document.removeEventListener(WORK_HISTORY_EVENT, asked);
      host?.remove();
    }
  });
});
