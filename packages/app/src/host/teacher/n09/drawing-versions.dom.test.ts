// @vitest-environment jsdom
// R-11: the student and the teacher see each version of a drawing at its place in the writing. Synthetic record and drawings.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReplayOutcome } from "@/client/replay";
import { goldenRecord, type GoldenRecord } from "@/client/replay-record/golden-records.fixture";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";

import { drawingVersionsMessages as t } from "./drawing-versions.messages.hr";
import ReplayPage from "./ReplayPage";
import StudentReplay from "./StudentReplay";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const given = vi.hoisted(() => ({ outcome: null as unknown, answer: null as unknown, asked: [] as [string, unknown][] }));
vi.mock("@/client/replay", async (original) => ({
  ...(await original<typeof import("@/client/replay")>()), loadReplay: vi.fn(async () => given.outcome),
}));
vi.mock("@/client/api", async (original) => ({
  ...(await original<object>()),
  createApi: () => async (id: string, input: { params: unknown }) => {
    given.asked.push([id, input.params]);
    if (id === "work.record-state.get") return { ok: true, status: 200, body: { state: "complete", affected: null } };
    return id === "work.replay-drawing-versions.get" ? given.answer : { ok: false, status: 404, code: "not_found" };
  },
}));
vi.mock("./usePasteThreshold", () => ({ usePasteThreshold: () => null }));

const ID = "00000000-0000-4000-8000-000000000001";
const PAGES = [
  ["student", () => h(StudentReplay, { documentId: ID, session: null })],
  ["teacher", () => h(ReplayPage, { documentId: ID, session: null, workHref: "/rad" })],
] as const;
const listed = ({ drawings }: GoldenRecord, mediaType = "image/png") => ({ ok: true, status: 200, body: { drawingVersions: drawings.map((drawing) => ({
  ...drawing, summary: drawing.version === 1 ? null : "Dodani prozori.", preview: { mediaType, byteSize: 4, sha256: "a".repeat(64) },
})) } });

let root: Root | null = null;
let golden: GoldenRecord;
beforeEach(async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
  golden = await goldenRecord("built");
  const player = await buildReplayPlayer(golden.record, createBrowserReplayStepsV4());
  if (!player.ok) throw new Error(player.reason);
  given.outcome = { kind: "ok", player, sessions: golden.sessions } as unknown as ReplayOutcome;
  given.asked = [];
});
afterEach(() => {
  act(() => root?.unmount()); root = null; document.body.innerHTML = "";
  window.history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
});

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 20)); });
async function show(page: () => ReturnType<typeof h>): Promise<HTMLElement> {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(page()));
  await settle();
  return host;
}
const fold = (host: HTMLElement) => host.querySelector("#rp-drawings")?.closest("section") ?? null;
const panel = (host: HTMLElement) => host.querySelector("[data-rp-window] [data-drawings-now]")!;
const now = (host: HTMLElement) => [...host.querySelectorAll("[data-drawings-now] [data-drawing-version]")].map((item) => item.getAttribute("data-drawing-version"));
const previews = () => given.asked.filter(([id]) => id === "work.work-drawing-preview.get").map(([, params]) => (params as { versionId: string }).versionId);
const button = (host: HTMLElement, name: string) => [...fold(host)!.querySelectorAll("button")].find((item) => item.textContent === name)!;

describe.each(PAGES)("the drawings in the replay, %s", (_who, page) => {
  it("opens each version at its change in the window and reads only the picture of the shown one", async () => {
    given.answer = listed(golden);
    const host = await show(page);
    expect([...fold(host)!.querySelectorAll("ol li span")].map((row) => row.textContent)).toEqual([
      "Ogledni nacrt, verzija 1. Dodano nakon promjene 4.", "Ogledni nacrt, verzija 2. Dodano nakon promjene 7.",
    ]);
    expect(previews()).toEqual([]);
    await act(async () => button(host, t.open(4)).click());
    await settle();
    expect(now(host)).toEqual(["1"]);
    expect(previews().at(-1)).toBe(golden.drawings[0]!.versionId);
    await act(async () => button(host, t.open(7)).click());
    await settle();
    expect(now(host)).toEqual(["2"]);
    expect(panel(host).textContent).toContain("Dodani prozori.");
    expect(previews().at(-1)).toBe(golden.drawings[1]!.versionId);
  });

  it("says that a preview the browser does not draw is not shown, and asks for none", async () => {
    given.answer = listed(golden, "application/pdf");
    const host = await show(page);
    await act(async () => button(host, t.open(4)).click());
    await settle();
    expect(panel(host).textContent).toContain(t.noPicture);
    expect(previews()).toEqual([]);
  });

  it("offers another try after a failed read, and says nothing of a work without drawings", async () => {
    given.answer = { ok: false, status: 503, code: "unavailable" };
    const host = await show(page);
    expect(fold(host)!.textContent).toContain(t.failed);
    given.answer = listed(golden);
    await act(async () => button(host, t.retry).click());
    await settle();
    expect(fold(host)!.textContent).toContain("Ogledni nacrt, verzija 1");
  });

  it.each([["none", { ok: true, status: 200, body: { drawingVersions: [] } }], ["not found", { ok: false, status: 404, code: "not_found" }]])(
    "has no section when the answer is %s", async (_name, answer) => {
      given.answer = answer;
      const host = await show(page);
      expect(host.textContent).toContain("Ogledni zakon glasi");
      expect(fold(host)).toBeNull();
    });
});

it("shows only the teacher's visible drawing version and requests only its preview", async () => {
  const versions = listed(golden).body.drawingVersions.filter((version) => version.version === 2);
  given.answer = { ok: true, status: 200, body: { drawingVersions: versions } };
  const host = await show(() => h(ReplayPage, { documentId: ID, session: null, workHref: "/rad" }));

  expect([...fold(host)!.querySelectorAll("ol li span")].map((row) => row.textContent)).toEqual([
    "Ogledni nacrt, verzija 2. Dodano nakon promjene 7.",
  ]);
  expect(previews()).toEqual([]);
  await act(async () => button(host, t.open(7)).click());
  await settle();
  expect(now(host)).toEqual(["2"]);
  expect(panel(host).textContent).toContain("Dodani prozori.");
  expect(previews()).toEqual([golden.drawings[1]!.versionId]);
});
