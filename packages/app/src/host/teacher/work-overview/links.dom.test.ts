// @vitest-environment jsdom
// R-53: what the summary page takes from "Kako je rad nastao" and "Udio rada" for its links. Invented figures.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import WorkShare from "../n06/WorkShare";
import { FAKE_SUMMARY } from "../n10/fake-port";
import WorkOverview from "./WorkOverview";

const [, second] = FAKE_SUMMARY.sessions.items;
vi.mock("./useSessionMixes", () => {
  const mixes = new Map();
  return { useSessionMixes: () => ({ mixes, changeAt: null }) };
});
vi.mock("./columns", async (original) => ({
  ...(await original<typeof import("./columns")>()),
  columnsOf: (rows: readonly unknown[]) => ({ by: "words", columns: rows.map((_, i) => ({ first: i === 0 ? null : 42, parts: null, removed: 0, words: null, events: [], height: 0, cut: false, depth: 0 })) }),
}));
vi.mock("../../shared/provenance/composition-read", () => ({
  readTeacherComposition: async () => ({ kind: "ready", composition: { shares: [{ kind: "typed", percent: 100, codePoints: 10 }] } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot>;
afterEach(() => { act(() => root.unmount()); document.body.innerHTML = ""; vi.unstubAllGlobals(); });
const host = () => { const el = document.body.appendChild(document.createElement("div")); root = createRoot(el); return el; };

it("tells the first change of each session the record names, by its start", async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
  const told = vi.fn();
  host();
  await act(async () => { root.render(h(WorkOverview, { documentId: "d", summary: { kind: "ok", summary: FAKE_SUMMARY }, replayHref: "/r", onFirsts: told })); });
  expect([...told.mock.lastCall![0]]).toEqual([[second!.from, 42]]);
});

it("leads from the share of the work to the table by paragraphs, only where the page has it", async () => {
  const el = host();
  await act(async () => { root.render(h(WorkShare, { documentId: "d", paragraphs: "pg-odlomci" })); });
  expect(el.querySelector("a[data-jump]")?.getAttribute("href")).toBe("#pg-odlomci");
  await act(async () => { root.render(h(WorkShare, { documentId: "d" })); });
  expect(el.querySelector("a")).toBeNull();
});
