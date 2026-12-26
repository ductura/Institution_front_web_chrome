// @vitest-environment jsdom
// R-79. Synthetic histories and nodes: invented filler text only.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";

import type { DocumentNodeV3 } from "@/domain/document";

import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { buildRecordV4, typeAtV4, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { createBrowserReplayStepsV4 } from "@/client/replay-record/replay-steps";

import { EventFacts } from "./EventFacts";
import { changedCharacters, placesOf, sourceUses } from "./event-facts";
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

  it("counts whole characters over every paragraph", () => {
    expect(changedCharacters([{ removed: "č", inserted: "😀a" }, { removed: "", inserted: "b" }])).toEqual({ added: 3, removed: 1 });
  });

  it("names the kind of evidence by the signed source of a real record, and none where the record does not say it (R-61)", async () => {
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
      ["unattributed", []],
    ]);
    act(() => root.unmount());
    host.remove();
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
    expect(facts["Kada"]).toBe("Promjena 2, sesija 1.");
    expect(facts["Gdje"]).toBe("Odlomak 5 završne verzije, poglavlje „Okvir”.Odlomaka kojih nema u završnoj verziji: 1.");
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
