// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { REVISION_ZERO_NODE_ID } from "@/domain/document/revision-zero";
import { buildReplayPlayer, type ReplayPlayer } from "@/client/replay-record/replay-player";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";
import { buildRecordV4, typeAtV4, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { StepComparison } from "./StepComparison";
import { N09Player } from "./ReplayPage";
import { shownRecord } from "./shown-record";

type Player = Extract<ReplayPlayer, { ok: true }>;
let record: Player;
const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
let permitted = true;
const current = () => permitted;
const open = vi.fn();
const suggestionId = "00000000-0000-4000-8000-000000000001";
beforeAll(async () => {
  const built = await buildRecordV4([
    [typeAtV4(1, "Prva verzija.")],
    [state => state.tr.insertText("Nova", 1, 5), typeAtV4(5, " ogledna")],
    [typeAtV4(1, "Privremeno "), {
      source: "unattributed",
      edit: state => state.tr.delete(1, state.doc.content.size - 1).insertText("Prva verzija.", 1),
    }],
  ]);
  const hash = built.hashes[2]!;
  const player = await buildReplayPlayer({
    startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
    restores: { [hash]: { kind: "restore", revision: 3, restoredFromRevision: 1 } },
    resolutions: { [hash]: { kind: "keep_local", conflictBaseRevision: 1 } },
    suggestions: { [hash]: { kind: "accepted_suggestion", suggestionId, authorRole: "teacher", beforeRevision: 2,
      anchor: { nodeId: REVISION_ZERO_NODE_ID, quote: "Nova", prefix: "", suffix: " ogledna", startHint: 0, endHint: 4 } } },
    arrivals: Object.fromEntries(built.hashes.slice(1).map(key => [key, { receivedAt: "2026-12-24T18:30:00.000Z", late: key === hash }]))
  }, createBrowserReplayStepsV4());
  if (!player.ok) throw new Error(player.reason);
  record = player;
});
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  document.body.append(host);
  root = createRoot(host);
  permitted = true;
  open.mockClear();
});
afterEach(() => { act(() => root.unmount()); host.remove(); });
function render(value = record, check = current) {
  act(() => root.render(h(StepComparison, { record: value, current: check, shownOf: shownRecord(value, []).shownOf, onOpen: open })));
}
function choose(a: number, b: number) {
  const form = host.querySelector<HTMLInputElement>('input[name="first"]')!.closest('[role="group"]')!;
  const fields = form.querySelectorAll("input");
  fields[0]!.value = String(a);
  fields[1]!.value = String(b);
  act(() => { form.querySelector("button")!.click(); });
  return [...form.closest("details")!.querySelectorAll("article")];
}
it("keeps every direct mark on its own step without leaking suggestion metadata", () => {
  render();
  const [last, first] = choose(6, 4);
  expect(last?.textContent).toContain("Vraćena verzija 1 kao verzija 3");
  expect(first?.textContent).not.toContain("Vraćena verzija");
  expect(first?.textContent).toContain("zadržan je lokalni tekst");
  expect(last?.textContent).not.toContain("zadržan je lokalni tekst");
  for (const cell of [last, first]) expect(cell?.textContent).toContain("Prijedlog je primijenjen na verziju 2.");
  expect(host.textContent).toContain("iz istog odsječka");
  expect(host.innerHTML).not.toContain(suggestionId);
  expect(host.innerHTML).not.toMatch(/Nova|ogledna/);
  const button = last!.querySelector("button")!;
  act(() => button.click());
  expect(open).toHaveBeenCalledWith(button, shownRecord(record, []).shownOf(6));
});
it("keeps selection order and lateness separate even for equal receipt minutes", () => {
  render();
  const [first, second] = choose(5, 2);
  expect(first?.getAttribute("aria-label")).toBe("Korak 5");
  expect(second?.getAttribute("aria-label")).toBe("Korak 2");
  expect(first?.textContent).toContain("stigao naknadno");
  expect(second?.textContent).not.toContain("stigao naknadno");
  expect(host.textContent).toContain("Redoslijed pisanja nije poznat.");
  expect(host.textContent).not.toMatch(/istodobno|neovisno|sukob/i);
  expect(choose(1, 2)[0]?.textContent).toContain("Vrijeme primitka nije dostupno.");
});
it("does not bridge a missing part or accept a repeated or missing step", () => {
  render({ ...record, entries: [...record.entries.slice(0, 1), { entry: "gap", gap: "resumed", beforeIndex: 2 }, ...record.entries.slice(1)] });
  expect(choose(3, 1)).toHaveLength(2);
  expect(host.textContent).toContain("nedostaje dio zapisa");
  expect(host.textContent).toContain("Uzrok nepoznat.");
  for (const index of [0, 1.5, 2, 7]) expect(choose(2, index)).toHaveLength(0);
});
it("distinguishes a device report from a gap in either direction", () => {
  render({ ...record, entries: record.entries.map(e => e.entry === "change" && e.change.index === 2
    ? { ...e, change: { ...e.change, stepsNotReceived: true } } : e) });
  for (const [a, b] of [[3, 1], [1, 3]] as const) {
    choose(a, b);
    expect(host.textContent).toContain("Uređaj je prijavio");
    expect(host.textContent).toContain("Uzrok nepoznat.");
    expect(host.textContent).not.toContain("nedostaje dio zapisa");
  }
  choose(2, 3);
  expect(host.textContent).not.toContain("Uređaj je prijavio");
  expect(host.textContent).not.toContain("Uzrok nepoznat.");
});
it("discards both selections permanently on a new record or a new access scope", () => {
  render();
  expect(choose(1, 2)).toHaveLength(2);
  render({ ...record });
  render();
  expect(host.querySelector("article")).toBeNull();
  expect(choose(1, 2)).toHaveLength(2);
  render(record, () => true);
  expect(host.querySelector("article")).toBeNull();
});
it("refuses a stale jump and clears both cards after access is revoked", () => {
  render();
  const [first] = choose(1, 2);
  permitted = false;
  act(() => first!.querySelector("button")!.click());
  expect(open).not.toHaveBeenCalled();
  permitted = true;
  render();
  expect(host.querySelector("article")).toBeNull();
  choose(1, 2);
  permitted = false;
  act(() => { window.dispatchEvent(new Event("focus")); });
  expect(host.querySelector("article")).toBeNull();
});
it.each(["student", "teacher"] as const)("exposes the comparison in %s replay even without sessions", (perspective) => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  try {
    act(() => root.render(h(N09Player, { player: record, perspective, replayCurrent: current })));
    const summary = [...host.querySelectorAll("summary")].find(node => node.textContent === "Usporedi dva koraka zapisa")!;
    expect(summary.closest("[hidden]")).toBeNull();
    act(() => summary.click());
    expect(summary.closest("details")!.open).toBe(true);
    expect(choose(6, 4)).toHaveLength(2);
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each(["student", "teacher"] as const)("explains why one recorded step cannot be compared in %s replay", async perspective => {
  const built = await buildRecordV4([[typeAtV4(1, "Jedan zapis može sadržavati više riječi.")]]);
  const player = await buildReplayPlayer({
    startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {},
  }, createBrowserReplayStepsV4());
  if (!player.ok) throw new Error(player.reason);
  expect(player.total).toBe(1);
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  try {
    act(() => root.render(h(N09Player, { player, perspective, replayCurrent: current })));
    const note = host.querySelector('[data-step-comparison="insufficient"]');
    expect(note?.textContent).toBe("Nedovoljno podataka za usporedbu koraka. Zabilježen je samo jedan korak.");
    expect(note?.closest("[hidden], details, [role=alert]")).toBeNull();
    expect(host.querySelector('input[name="first"]')).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("keeps a short complete record distinct from absent, incomplete and withheld evidence", () => {
  const step = record.entries[0]!;
  if (step.entry !== "change") throw new Error("expected a change");
  const single = { ...record, total: 1, entries: [step] };
  render(single);
  expect(host.querySelector('[data-step-comparison="insufficient"]')).not.toBeNull();
  permitted = false;
  act(() => { window.dispatchEvent(new Event("focus")); });
  expect(host.textContent).toBe("");
  permitted = true;
  render(single, () => false);
  expect(host.textContent).toBe("");
  render({ ...record, total: 0, entries: [] });
  expect(host.textContent).toBe("");
  render({ ...single, end: "stopped" });
  expect(host.textContent).toBe("");
  render({ ...single, entries: [{ entry: "gap", gap: "resumed", beforeIndex: 1 }, step] });
  expect(host.textContent).toBe("");
  render({ ...single, entries: [{ entry: "change", change: { ...step.change, stepsNotReceived: true } }] });
  expect(host.textContent).toBe("");
  const grouped: Player = { ...record, total: 2, entries: [
    { entry: "change", change: { ...step.change, kind: "structure", sourceOrder: "start" } },
    { entry: "change", change: { ...step.change, index: 2, kind: "structure", sourceOrder: "continuation" } },
  ] };
  expect(shownRecord(grouped, []).player.total).toBe(1);
  render(grouped);
  expect(host.textContent).not.toContain("Nedovoljno podataka");
  expect(choose(1, 2)).toHaveLength(2);
});
