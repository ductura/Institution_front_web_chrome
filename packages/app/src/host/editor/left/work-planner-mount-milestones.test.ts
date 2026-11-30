// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { leftSectionsFor } from "./LeftSectionsHost";

// FUN-PLANER-WEB-STUDENT (mount): "Međurokovi" shows under the planner of a course work and a mentored work never reads them.
const reads = vi.hoisted(() => ({ ids: [] as string[] }));
vi.mock("../chapter-length/milestone-stages", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  readStages: async (id: string) => { reads.ids.push(id); return { kind: "ready", stages: [{ id: "s1", title: "Prvi nacrt", date: "1. prosinca 2099.", when: "za 5 dana", past: false }] }; },
}));
vi.mock("./use-left", async (original) => ({ ...(await original<Record<string, unknown>>()), useWorkSnapshot: () => ({ headings: [], words: [], total: 0, figures: [], current: 0, selected: "" }) }));
vi.mock("@/components/editor/LocalDocument", async (original) => ({ ...(await original<Record<string, unknown>>()), useLocalEditor: () => null }));
vi.mock("../../../../../../src/components/editor/LocalDocument.tsx", async (original) => ({ ...(await original<Record<string, unknown>>()), useLocalEditor: () => null }));
vi.mock("../chapter-length/use-chapter-targets", () => ({ useChapterTargets: () => new Map() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let host: HTMLDivElement | null = null;
afterEach(() => { host?.remove(); host = null; reads.ids = []; });
async function mount(node: unknown) {
  host = document.createElement("div");
  document.body.append(host);
  await act(async () => { createRoot(host!).render(createElement("div", null, node as never)); });
  return host;
}

describe("Međurokovi in the planner card", () => {
  it("reads and shows the stages of a course work's document", async () => {
    const el = await mount(leftSectionsFor("rad-1", "dok-1", "2099-12-12T10:00:00Z", undefined, true).progress);
    expect(reads.ids).toEqual(["dok-1"]);
    expect(el.querySelector("[data-milestones=ready]")?.textContent).toContain("Prvi nacrt");
    expect(el.querySelector("[data-work-planner]")).not.toBeNull();
  });
  it("does not read or show them for a mentored work (no double display with the mentor dates)", async () => {
    const el = await mount(leftSectionsFor("rad-2", "dok-2", "2099-12-12T10:00:00Z").progress);
    expect(reads.ids).toEqual([]);
    expect(el.querySelector("[data-milestones]")).toBeNull();
    expect(el.querySelector("[data-work-planner]")).not.toBeNull();
  });
  it("does not read without a document id", async () => {
    await mount(leftSectionsFor("rad-3", undefined, null, undefined, true).progress);
    expect(reads.ids).toEqual([]);
  });
});
