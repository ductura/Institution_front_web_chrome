// @vitest-environment jsdom
// Prototype plus.js `rok`: the student's own chapter deadlines are listed among the "Rokovi", soonest first.
// The chapters and the work's plan are faked; all names and days are invented.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { DuesApi } from "../draft-panel/chapter-dues";
import { Deadlines } from "./LeftSectionsHost";
import { leftHr } from "./messages.hr";

const toc = vi.hoisted(() => ({
  entries: [
    { key: "k-uvod", id: "k-uvod", level: 1, number: "1", title: "Uvod" },
    { key: "k-metode", id: "k-metode", level: 1, number: "2", title: "Metode" },
    { key: "k-zakljucak", id: "k-zakljucak", level: 1, number: "3", title: "Zaključak" },
  ],
}));
vi.mock("@/components/editor/LocalDocument", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useLocalEditorIfAny: () => ({}),
  useLocalDocumentId: () => "dok-1",
}));
vi.mock("../../../../../editor-core/src/outline/index.ts", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  createTocStore: () => {
    const snapshot = { entries: toc.entries, currentKey: null, canMoveUp: false, canMoveDown: false, editable: false };
    return { subscribe: () => () => {}, getSnapshot: () => snapshot };
  },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const NOW = new Date(2026, 11, 4, 10, 0);

describe("chapter deadlines among the Rokovi", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); root = undefined; document.body.innerHTML = ""; localStorage.clear(); });
  const show = async (dues: Record<string, string>) => {
    const duesApi: DuesApi = { read: vi.fn(async () => ({ kind: "ready", dues }) as const), set: vi.fn() };
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => {
      root?.render(createElement(Deadlines, { workId: "rad-1", documentId: "dok-1", now: NOW, duesApi, readRevision: async () => ({ kind: "unavailable" as const }) }));
    });
    return host;
  };

  it("lists each chapter with a deadline by number and title, soonest first, with the days to it", async () => {
    const host = await show({ "k-zakljucak": "2026-12-03", "k-metode": "2026-12-07" });
    const lines = [...host.querySelectorAll("[data-chapter-dues] li")].map((li) => li.textContent);
    expect(lines).toEqual([
      `${leftHr.deadlines.chapterDue("3 Zaključak")}, 3. 12. 2026., ${leftHr.deadlines.late(1)}, ${leftHr.deadlines.chapterDueSub}`,
      `${leftHr.deadlines.chapterDue("2 Metode")}, 7. 12. 2026., ${leftHr.deadlines.in(3)}, ${leftHr.deadlines.chapterDueSub}`,
    ]);
  });

  it("shows nothing for chapters without a deadline", async () => {
    const host = await show({});
    expect(host.querySelector("[data-chapter-dues]")).toBeNull();
  });
});
