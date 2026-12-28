// @vitest-environment jsdom
// R-54 in the window: the replay narrowed to what stayed in the work, and to what was discarded. Invented text only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV3 } from "@/client/replay-record/replay-steps";
import { buildRecordV3, V3_START_JCS, type V3Edit } from "@/client/replay-record/replay-record-v3.fixture";
import { fateScopes } from "./fates";
import { fateMessages as t } from "./fates.messages.hr";
import { n09Messages as m, trackMessages as tm } from "./messages.hr";
import { N09Player } from "./ReplayPage";
import { pickScope, press, setSpeed } from "./settings.fixture";
import { historiesOf } from "./video";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(Element.prototype, "scrollTo", { configurable: true, value: () => undefined });
});
afterEach(() => {
  act(() => root?.unmount()); root = null; document.body.innerHTML = "";
  vi.unstubAllGlobals();
  delete (Element.prototype as { scrollTo?: unknown }).scrollTo;
});

const append = (value: string): V3Edit => (state) => state.tr.insertText(value, state.doc.content.size - 1);
const takeBack = (length: number): V3Edit => (state) => state.tr.delete(state.doc.content.size - 1 - length, state.doc.content.size - 1);

type Break = "starts_later" | "resumed" | "stopped" | "reported";

async function build(edits: readonly V3Edit[], interruption?: Break) {
  const r = await buildRecordV3(edits.map((edit) => [edit]));
  const built = await buildReplayPlayer({
    startDocument: V3_START_JCS, segments: r.segments, head: r.head, resumeDocuments: {},
    stepsNotReceived: interruption === "reported" ? { [r.hashes[1]!]: { statedBy: "client" } } : {},
  }, createBrowserReplayStepsV3());
  if (!built.ok) throw new Error(built.reason);
  const player = { ...built };
  if (interruption === "stopped") player.end = "stopped";
  if (interruption === "starts_later" || interruption === "resumed") {
    const at = interruption === "starts_later" ? 0 : 1;
    player.entries = [
      ...built.entries.slice(0, at), { entry: "gap", gap: interruption, beforeIndex: at + 1 }, ...built.entries.slice(at),
    ];
  }
  return player;
}

async function mount(edits: readonly V3Edit[], interruption?: Break) {
  const player = await build(edits, interruption);
  return show(player);
}

function refresh(player: Awaited<ReturnType<typeof build>>) {
  act(() => root!.render(h(N09Player, { player, sessions: [], target: { kind: "step", index: 1 } })));
}

function show(player: Awaited<ReturnType<typeof build>>) {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  refresh(player);
  return host.querySelector<HTMLElement>(`[role=dialog][aria-label="${m.popTitle}"]`)!;
}
const choices = (pop: HTMLElement) => {
  press(pop.querySelector<HTMLButtonElement>("[data-rp-scope]")!);
  return [...pop.querySelectorAll("#rp-scope li button")].map((b) => b.textContent);
};
const track = (pop: HTMLElement) => pop.querySelector<HTMLInputElement>('input[type="range"]')!;

it("replays only the changes whose text stayed, or only those that left nothing", async () => {
  const pop = await mount([append(" Prva."), append(" Odbačeno."), takeBack(10), append(" Druga."), append(" Treća.")]);
  pickScope(pop, t.discarded);
  expect(pop.querySelector("[data-rp-scope]")!.textContent).toBe(t.discarded);
  expect(track(pop).max).toBe("1");
  expect(pop.querySelector('[role="document"]')!.textContent).toContain("Odbačeno.");
  pickScope(pop, t.kept);
  expect(track(pop).max).toBe("3");
  expect(choices(pop)).toEqual(expect.arrayContaining([`${t.kept}${t.count(3)}`, `${t.discarded}${t.count(1)}`]));
  press([...pop.querySelectorAll<HTMLButtonElement>("#rp-scope li button")].find((b) => b.textContent === m.scopeChipWhole)!);
  expect(track(pop).max).toBe("5");
  expect(pop.querySelector("[data-rp-scope]")!.getAttribute("aria-label")).toBe(tm.scopeLabel(m.scopeChipWhole));
});

it("offers neither when nothing was discarded", async () => {
  expect((await mount([append(" Prva."), append(" Druga.")]).then(choices)).join()).not.toContain(t.discarded);
});

it("replays the discarded insertion even when none of the added text remains", async () => {
  const text = " Odbačeno.";
  const pop = await mount([append(text), takeBack(text.length)]);
  const options = choices(pop);
  expect(options).toContain(`${t.discarded}${t.count(1)}`);
  expect(options.join()).not.toContain(t.kept);
  press([...pop.querySelectorAll<HTMLButtonElement>("#rp-scope li button")].find((b) => b.textContent === `${t.discarded}${t.count(1)}`)!);
  expect(track(pop).max).toBe("1");
  expect(pop.querySelector('[role="document"]')!.textContent).toContain(text.trim());
  pickScope(pop, m.scopeChipWhole);
  expect(track(pop).max).toBe("2");
});

it("offers no scopes for absent histories or gaps alone", () => {
  const record = { entries: [], end: "complete" } as const;
  expect(fateScopes(new Map(), 0, record)).toEqual([]);
  expect(fateScopes(new Map([["a", [{ entry: "gap", gap: "not_resumed", beforeIndex: 1 }]]]), 0, record)).toEqual([]);
});

const retyped = [append(" Uvod"), takeBack(5), append(" Uvod")];

it("also checks continuity in paragraph histories before classifying a deletion", async () => {
  const player = await build(retyped);
  const changes = player.entries.flatMap((e) => e.entry === "change" ? [e.change] : []);
  const histories = historiesOf(changes, player.paragraphHistory);
  expect(fateScopes(histories, player.total, player).map((f) => f.steps)).toEqual([[3], [1]]);
  for (const [id, rows] of histories) {
    histories.set(id, [rows[0]!, { entry: "gap", gap: "resumed", beforeIndex: 2 }, ...rows.slice(1)]);
  }
  expect(fateScopes(histories, player.total, player)).toEqual([]);
});

it("keeps a recorded deletion and a new insertion of the same words distinct", async () => {
  const options = choices(await mount(retyped));
  expect(options).toContain(t.discarded + t.count(1));
  expect(options).toContain(t.kept + t.count(1));
});

it.each(["starts_later", "resumed", "stopped", "reported"] as const)(
  "keeps the whole work available without claiming text origins across %s", async (interruption) => {
    const pop = await mount(retyped, interruption);
    const options = choices(pop);
    expect(options).toContain(m.scopeChipWhole);
    expect(options.join()).not.toContain(t.kept);
    expect(options.join()).not.toContain(t.discarded);
    expect(track(pop).max).toBe("3");
  },
);

it("does not keep replaying a fate scope if a refreshed record reports missing steps", async () => {
  const player = await build(retyped, "reported");
  const first = await build(retyped);
  const pop = show(first);
  pickScope(pop, t.discarded);
  expect(track(pop).max).toBe("1");
  refresh(player);
  expect(pop.querySelector("[data-rp-scope]")!.textContent).toBe(m.scopeChipWhole);
  expect(track(pop).max).toBe("3");
  refresh(first);
  expect(track(pop).max).toBe("3");
});

it("drops a stale choice when the same number of changes now has different origins", async () => {
  const changed = await build([append(" A"), append(" B"), takeBack(2)]);
  const pop = await mount(retyped);
  pickScope(pop, t.discarded);
  refresh(changed);
  expect(track(pop).max).toBe("3");
  expect(pop.querySelector("[data-rp-scope]")!.textContent).toBe(m.scopeChipWhole);
});

it("keeps the selection on redraw, speed change and movement within the same record", async () => {
  const player = await build([append(" A"), append(" B"), takeBack(2), append(" C")]);
  const pop = show(player);
  pickScope(pop, t.kept);
  setSpeed(pop, 8);
  press(pop.querySelector<HTMLButtonElement>(`button[aria-label="${m.next}"]`)!);
  refresh(player);
  expect(pop.querySelector("[data-rp-scope]")!.textContent).toBe(t.kept);
  expect(track(pop).max).toBe("2");
  expect(pop.querySelector('[role="document"]')!.textContent).toContain(" C");
});

it.each([true, false])("validates the previous view against the current record (changed: %s)", async (changed) => {
  const clean = await build([append(" A"), append(" B"), append(" C")]);
  const pop = await mount(retyped);
  const clock = vi.spyOn(Date, "now").mockReturnValue(1_000);
  try {
    pickScope(pop, t.discarded);
    clock.mockReturnValue(3_000);
    pickScope(pop, m.scopeChipWhole);
    if (changed) refresh(clean);
    press(pop.querySelector<HTMLButtonElement>(`button[aria-label="${m.barPrevious}"]`)!);
    expect(pop.querySelector("[data-rp-scope]")!.textContent).toBe(changed ? m.scopeChipWhole : t.discarded);
    expect(track(pop).max).toBe(changed ? "3" : "1");
  } finally { clock.mockRestore(); }
});
