// @vitest-environment jsdom
// R-79. Synthetic histories and nodes: invented filler text only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import type { DocumentNodeV3 } from "@/domain/document";

import { buildReplayPlayer, type ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { buildRecordV4, typeAtV4, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { BLOCK_D, buildRecord, jcsOf, recordSchema, serverReplayer, sha, startNode } from "@/client/replay-record/replay-record.fixture";
import { replayBlocks, replaySources } from "@/components/replay/replay-view";
import { createBrowserReplayStepsV1, createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";
import { formatDateTimeHr } from "@/lib/i18n/hr";

import { EventFacts } from "./EventFacts";
import { changedCharacters, completeUntil, lateSegments, placesOf, sourceUses } from "./event-facts";
import type { Histories } from "./video";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const text = (value: string) => ({ type: "text", text: value, marks: [] });
const cite = (sourceId: string, locator?: string) => ({ type: "citation", sourceId, locator });
const node = (id: string, children: unknown[], level?: number) =>
  ({ id, type: level ? "heading" : "paragraph", ...(level && { level }), children }) as unknown as DocumentNodeV3;
const nodes = [
  node("p0", [text("Predgovor.")]),
  node("h1", [text("Uvod")], 1),
  node("p1", [text("A"), cite("s2", "12"), cite("s2", "14")]),
  node("h2", [text("Okvir")], 2),
  node("p2", [text("B"), cite("s1"), cite("s2")]),
  node("h3", [text("Zaključak")], 1),
  node("p3", [text("C"), cite("s1"), cite("nema")]),
];
const sources = [
  { id: "s1", authors: [{ family: "Uzorak" }], year: 2020 },
  { id: "s2", authors: [{ family: "Primjer" }], year: 2021 },
];
const work = { nodes, sources };
const entry = (index: number) => ({ entry: "change", index, kind: "insert", source: "editor", before: "", after: "x", removed: "", inserted: "x" });
const histories = new Map([["p1", [entry(1), entry(4)]], ["p2", [entry(2)]]]) as unknown as Histories;

describe("event facts", () => {
  it("places a paragraph in its innermost chapter, and in none before the first heading", () => {
    const places = placesOf(nodes);
    expect(places.get("p0")).toEqual({ ordinal: 1, chapter: null });
    expect(places.get("p1")).toEqual({ ordinal: 3, chapter: "Uvod" });
    expect(places.get("p2")).toEqual({ ordinal: 5, chapter: "Okvir" });
    expect(places.get("p3")).toEqual({ ordinal: 7, chapter: "Zaključak" });
  });

  it("lists sources in the order of the work, each paragraph once, with its last change", () => {
    const uses = sourceUses(work, histories);
    expect(uses.map((use) => use.sourceId)).toEqual(["s2", "s1", "nema"]);
    expect(uses[0]!.label).toContain("Primjer 2021");
    expect(uses[0]!.label).not.toContain("12");
    expect(uses[0]!.paragraphs).toEqual([{ id: "p1", ordinal: 3, last: 4 }, { id: "p2", ordinal: 5, last: 2 }]);
    expect(uses[1]!.paragraphs).toEqual([{ id: "p2", ordinal: 5, last: 2 }, { id: "p3", ordinal: 7, last: null }]);
  });

  it("finds a source cited only inside a formatted footnote, in its place (ED-POB-38)", () => {
    const note = { type: "footnote", text: "Vidi", content: [text("Vidi "), cite("s1", "3")] };
    const uses = sourceUses({ ...work, nodes: [node("p1", [note, cite("s2")])] }, histories);
    expect(uses.map((use) => [use.sourceId, use.paragraphs.map((p) => p.id)])).toEqual([["s1", ["p1"]], ["s2", ["p1"]]]);
  });

  it("counts every source of one citation that names several (R-79)", () => {
    const several = { ...cite("s1", "4"), also: [{ sourceId: "s2", locator: "9" }] };
    const uses = sourceUses({ ...work, nodes: [node("p1", [several])] }, histories);
    expect(uses.map((use) => [use.sourceId, use.paragraphs.map((p) => p.id)])).toEqual([["s1", ["p1"]], ["s2", ["p1"]]]);
    expect(uses[0]!.label).toContain("Uzorak 2020");
    expect(uses[0]!.label).not.toContain("Primjer");
  });

  it("counts whole characters over every paragraph", () => {
    expect(changedCharacters([{ removed: "č", inserted: "😀a" }, { removed: "", inserted: "b" }])).toEqual({ added: 3, removed: 1 });
  });

  it("names the kind of evidence by the signed source of a real record, and says so where the record does not say it (R-61)", async () => {
    const importId = "00000000-0000-4000-8000-0000000000a1";
    const built = await buildRecordV4([[
      typeAtV4(1, "Unos"),
      { source: "paste", edit: typeAtV4(1, "Lijepljenje") },
      { source: "unattributed", edit: typeAtV4(1, "Uvoz"), studioImport: { importId, importManifestSha256: "e".repeat(64) } },
      { source: "unattributed", edit: typeAtV4(1, "Program") },
    ]]);
    const player = await buildReplayPlayer({ startDocument: V4_START_JCS, segments: built.segments, head: built.head, resumeDocuments: {} }, createBrowserReplayStepsV4());
    if (!player.ok) throw new Error(player.reason);
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const said = player.entries.flatMap((shown) => {
      if (shown.entry !== "change") return [];
      const { change } = shown;
      act(() => root.render(createElement(EventFacts, { change, edits: [], histories, onPick: () => undefined, session: null, what: "Promjena", work })));
      const how = [...host.querySelectorAll("dl > div")].find((row) => row.querySelector("dt")!.textContent === "Kako")!;
      return [[change.source, [...how.querySelectorAll("p")].slice(1).map((line) => line.textContent)]];
    });
    expect(said).toEqual([
      ["editor", ["Vrsta dokaza: opaženo."]],
      ["paste", ["Vrsta dokaza: opaženo."]],
      ["import", ["Vrsta dokaza: uvezeno. U ovom zapisu nema podataka o nastanku sadržaja prije uvoza."]],
      ["unattributed", ["Razina dokaza nije zabilježena."]],
    ]);
    act(() => root.unmount());
    host.remove();
  });

  it("shows the first event and segment minutes without inferring lateness (R-132, R-169)", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const when = (fields: object) => {
      const change = { index: 3, kind: "insert", source: "editor", blockIds: ["p1"], segment: 0, evidenceKind: "observed", ...fields } as unknown as ReplayPlayerChange;
      act(() => root.render(createElement(EventFacts, { change, edits: [], histories, onPick: () => undefined, session: "Sesija 2", what: "Promjena", work })));
      return [...host.querySelectorAll("dl > div")].find((row) => row.querySelector("dt")!.textContent === "Kada")!.querySelector("dd")!.textContent;
    };
    const arrival = { recorded: "2026-10-12T08:02:00.000Z", received: "2026-10-12T14:30:00.000Z", late: false };
    const first = "Promjena 3, sesija 2.Prvi korak pripada događaju broj 7 u odsječku 1.";
    const both = first + "Zabilježeni kraj odsječka: 12. listopada 2026. u 10:02. Primitak na poslužitelju: 12. listopada 2026. u 16:30.";
    expect(when({ sequence: 7, arrival })).toBe(both);
    expect(when({ sequence: 7, arrival: { ...arrival, late: true } })).toBe(both + " Odsječak je stigao naknadno. Razlog naknadnog primitka nije poznat.");
    const autumn = { recorded: "2026-10-25T00:25:00.000Z", received: "2026-10-25T01:25:00.000Z", late: true };
    expect(when({ arrival: autumn })).toContain("02:25 (UTC+2). Primitak na poslužitelju: 25. listopada 2026. u 02:25 (UTC+1).");
    const reverse = when({ arrival: { recorded: autumn.received, received: autumn.recorded, late: false } });
    expect(reverse).toContain("02:25 (UTC+1). Primitak na poslužitelju: 25. listopada 2026. u 02:25 (UTC+2).");
    expect(reverse).not.toContain("naknadno");
    const spring = { recorded: "2026-03-29T00:50:00.000Z", received: "2026-03-29T01:10:00.000Z", late: true };
    expect(when({ arrival: spring })).toContain("01:50 (UTC+1). Primitak na poslužitelju: 29. ožujka 2026. u 03:10 (UTC+2).");
    expect(when({ arrival: { ...autumn, received: "?" } })).not.toContain("UTC");
    expect(when({ sequence: 7 })).toBe(first + "Vrijeme primitka nije dostupno.");
    expect(when({})).toBe("Promjena 3, sesija 2.Vrijeme primitka nije dostupno.");
    act(() => root.unmount());
    host.remove();
  });

  it("orders changes by the chain and shows both minutes when the device clock is wrong (R-169)", async () => {
    const built = buildRecord(startNode, [
      { at: "10:05", events: [{ edit: tr => tr.insert(1, recordSchema.text("A")) }] },
      // The device clock was set back between the segments; the server received them in chain order.
      { at: "08:00", events: [{ edit: tr => tr.insert(2, recordSchema.text("B")) }] },
    ]);
    const received = ["2026-10-20T10:06:00.000Z", "2026-10-20T10:07:00.000Z"];
    const arrivals = Object.fromEntries(built.hashes.map((hash, i) => [hash, { receivedAt: received[i]!, late: false }]));
    const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: built.segments, head: built.head, resumeDocuments: {}, arrivals }, createBrowserReplayStepsV1());
    if (!player.ok) throw new Error(player.reason);
    const changes = player.entries.flatMap(shown => shown.entry === "change" ? [shown.change] : []);
    const ends = built.segments.map(s => (JSON.parse(s) as { observedEndedAt: string }).observedEndedAt);
    expect(Date.parse(ends[1]!)).toBeLessThan(Date.parse(ends[0]!));
    expect(changes.map(c => [c.index, c.segment, c.arrival!.recorded, c.arrival!.received])).toEqual([[1, 0, ends[0], received[0]], [2, 1, ends[1], received[1]]]);
    const host = document.createElement("div");
    const root = createRoot(host);
    act(() => root.render(createElement(EventFacts, { change: changes[1]!, edits: [], histories: new Map(), onPick: vi.fn(), session: null, what: "Unos", work })));
    const shown = host.querySelectorAll("dd")[1]!.textContent;
    expect(shown).toContain(formatDateTimeHr(ends[1]!));
    expect(shown).toContain(formatDateTimeHr(received[1]!));
    act(() => root.unmount());
  });

  it.each(["live", "stopped", "resumed"])("locates a change only in the last verified state (%s)", async (mode) => {
    const next = serverReplayer.load({ schemaVersion: 1, nodes: [{ type: "paragraph", id: BLOCK_D, children: [] }] });
    const built = buildRecord(startNode, [
      { at: "10:00", events: [{ edit: tr => tr.insert(1, recordSchema.text("A")) }] },
      { at: "10:05", ...(mode === "live" ? {} : { from: next }), events: [{ edit: tr => tr.insert(1, recordSchema.text("B")) }] },
    ]);
    const resumeDocuments = mode === "resumed" ? { [sha(jcsOf(next))]: jcsOf(next) } : {};
    const player = await buildReplayPlayer({ startDocument: jcsOf(startNode), segments: built.segments, head: built.head, resumeDocuments }, createBrowserReplayStepsV1());
    if (!player.ok) throw new Error(player.reason);
    expect(player.end).toBe(mode === "stopped" ? "stopped" : "complete");
    expect(player.total).toBe(mode === "stopped" ? 1 : 2);
    const change = player.entries.find(e => e.entry === "change")!.change;
    const doc = player.documentAt(player.total);
    const snapshot = { nodes: replayBlocks(doc)!, sources: replaySources(doc) };
    const host = document.createElement("div");
    const root = createRoot(host);
    act(() => root.render(createElement(EventFacts, { change, edits: [], histories: new Map(), onPick: vi.fn(), session: null, what: "Unos", work: snapshot })));
    expect(host.querySelectorAll("dd")[2]!.textContent).toBe(mode === "resumed"
      ? "Odlomak nije u posljednjem provjerenom stanju rada." : "Odlomak 1 u posljednjem provjerenom stanju rada.");
    expect(host.textContent).not.toContain("završn");
    act(() => root.unmount());
  });

  it("keeps facts but makes no absence claims or jumps without readable paragraphs", () => {
    const host = document.createElement("div");
    const root = createRoot(host);
    const change = { index: 1, kind: "insert", source: "editor", blockIds: ["p1"], segment: 0 } as const;
    act(() => root.render(createElement(EventFacts, { change, edits: [], histories, onPick: vi.fn(), session: null, what: "Unos", work: { nodes: [], sources } })));
    expect(host.textContent).toContain("Promjena 1.");
    expect(host.textContent).toContain("Nema dostupnih odlomaka za provjeru mjesta promjene.");
    expect(host.textContent).toContain("Nema dostupnih odlomaka za provjeru navoda.");
    expect(host.textContent).not.toMatch(/Odlomak nije|nema navoda izvora/);
    expect(host.querySelector("button")).toBeNull();
    act(() => root.unmount());
  });

  it("answers the five questions, says that no reason was recorded and opens a paragraph's last change", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const onPick = vi.fn();
    const change = { index: 2, kind: "insert", source: "paste", blockIds: ["p2", "obrisan"], segment: 0, evidenceKind: "observed" } as const;
    act(() => root.render(createElement(EventFacts, { change, edits: [{ removed: "", inserted: "ab" }], histories, onPick, session: "Sesija 1", what: "Zalijepljeno", work })));
    const facts = Object.fromEntries([...host.querySelectorAll("dl > div")].map((row) => [row.querySelector("dt")!.textContent, row.querySelector("dd")!.textContent]));
    expect(Object.keys(facts)).toEqual(["Što", "Kada", "Gdje", "Zašto", "Kako", "Navedeni izvori"]);
    expect(facts["Što"]).toBe("Zalijepljeno. Dodano znakova: 2.");
    expect(facts["Kada"]).toBe("Promjena 2, sesija 1.Vrijeme primitka nije dostupno.");
    expect(facts["Gdje"]).toBe("Odlomak 5 u posljednjem provjerenom stanju rada, poglavlje „Okvir”.Odlomaka kojih nema u posljednjem provjerenom stanju rada: 1.");
    expect(facts["Zašto"]).toBe("Razlog nije zabilježen.");
    // R-61: the kind of evidence stands, beside the way the text was entered.
    expect(facts["Kako"]).toMatch(/\S\.Vrsta dokaza: opaženo\.$/);
    expect(facts["Navedeni izvori"]).toContain("Uzorak 2020");
    act(() => host.querySelector<HTMLButtonElement>("li button")!.click());
    expect(onPick).toHaveBeenCalledWith(4);
    act(() => root.unmount());
    host.remove();
  });
});

it("reports only marked, shown segments in record order, even after skipped steps or a reversed device clock", () => {
  const first = { recorded: "2026-10-12T08:03:00.000Z", received: "2026-10-12T08:08:00.000Z", late: true };
  const last = { ...first, recorded: "2026-10-12T07:03:00.000Z" };
  const base = { blockIds: ["p"], kind: "insert" as const, source: "editor" as const };
  expect(lateSegments([
    { ...base, index: 2, segment: 0, arrival: first },
    { ...base, index: 3, segment: 0, arrival: first },
    { ...base, index: 4, segment: 1 },
    { ...base, index: 6, segment: 3, arrival: { ...first, late: false } },
    { ...base, index: 7, segment: 4, arrival: last },
  ])).toEqual([{ index: 2, segment: 0, arrival: first }, { index: 7, segment: 4, arrival: last }]);
});

describe("completeUntil (R-132)", () => {
  const change = (received: string, over: Partial<ReplayPlayerChange> = {}) =>
    ({ entry: "change" as const, change: { arrival: { recorded: received, received, late: false }, ...over } as ReplayPlayerChange });

  it("names the last receipt before a gap of the record, never a later one", () => {
    expect(completeUntil([change("a"), change("b"), { entry: "gap", gap: "resumed", beforeIndex: 3 }, change("c")], "c")).toBe("b");
  });

  it("names the last receipt of an unbroken record, and none when it starts broken", () => {
    expect(completeUntil([change("a")], "a")).toBe("a");
    expect(completeUntil([{ entry: "gap", gap: "starts_later", beforeIndex: 1 }, change("a")], "a")).toBeNull();
  });
});
