// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { buildReplayPlayer } from "@/client/replay-record/replay-player";
import { V3_SOURCE } from "@/client/replay-record/replay-record-v3.fixture";
import { buildRecordV4, V4_START_JCS } from "@/client/replay-record/replay-record-v4.fixture";
import { REVISION_ZERO_V5_JCS } from "@/domain/document/revision-zero";
import { createBrowserReplayStepsV4, createBrowserReplayStepsV5 } from "@/client/replay-record/replay-steps";
import { SourceHistory, sourceEvents, sessionSources } from "./SourceHistory";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("keeps each receipt on its raw step across citation removal, regrouping and reuse of a source id", async () => {
  const { segments, hashes, head } = await buildRecordV4([
    [s => s.tr.setDocAttribute("sources", [V3_SOURCE])],
    [s => s.tr.insert(1, s.schema.nodes.citation!.create({ sourceId: V3_SOURCE.id, locator: "4" }))],
    [s => s.tr.delete(1, 2)],
    [s => s.tr.setDocAttribute("sources", [])],
    [s => s.tr.setDocAttribute("sources", [{ ...V3_SOURCE, title: "Drugi ogledni naslov" }])],
  ]);
  const record = await buildReplayPlayer({
    startDocument: V4_START_JCS, segments, head, resumeDocuments: {},
    arrivals: {
      [hashes[0]!]: { receivedAt: "2026-10-20T10:00:00.000Z", late: false },
      [hashes[1]!]: { receivedAt: "2026-10-20T10:08:00.000Z", late: true },
      [hashes[2]!]: { receivedAt: "2026-10-20T10:09:00.000Z", late: true },
      [hashes[3]!]: { receivedAt: "2026-10-20T10:10:00.000Z", late: true },
    },
  }, createBrowserReplayStepsV4());
  if (!record.ok) throw new Error(record.reason);
  const events = sourceEvents(record, i => Math.ceil(i / 2));
  expect(sessionSources(events, [{ first: 1, last: 3 }])).toEqual([new Set([V3_SOURCE.id])]);
  const host = document.createElement("div");
  const root = createRoot(host);
  const onOpen = vi.fn();
  try {
    act(() => root.render(h(SourceHistory, { record, events, onOpen })));
    const details = host.querySelector("details")!;
    act(() => {
      details.open = true;
      details.dispatchEvent(new Event("toggle"));
    });
    const rows = [...host.querySelectorAll("li")];
    expect(rows).toHaveLength(5);
    for (const [i, minute] of ["12:00", "12:08", "12:09", "12:10"].entries()) {
      expect(rows[i]!.textContent).toContain(V3_SOURCE.title);
      expect(rows[i]!.textContent).toContain("Primitak na poslužitelju: 20. listopada 2026. u " + minute);
    }
    expect(rows[2]!.textContent).toContain("Dio rada na mjestu 1");
    expect(rows[2]!.textContent).toContain("Broj navoda prije promjene 1, poslije 0");
    expect(rows[4]!.textContent).toContain("Drugi ogledni naslov");
    expect(rows[4]!.textContent).toContain("Vrijeme primitka nije dostupno.");
    expect(host.textContent).toContain("nije poznato je li izvor tada provjeren");
    const action = rows[2]!.querySelector("button")!;
    act(() => action.click());
    expect(onOpen).toHaveBeenCalledWith(action, 2);
  } finally { act(() => root.unmount()); }
});

it("distinguishes a v5 article from a page, secondary and repeated sources and a citation in a note", async () => {
  const other = { ...V3_SOURCE, id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", title: "Drugi ogledni naslov" };
  const atom = { sourceId: V3_SOURCE.id, locator: "4", locatorKind: "article", also: [
    { sourceId: other.id, locator: "4", locatorKind: "page", prefix: "vidi", suffix: "nadalje", suppressAuthor: true },
    { sourceId: other.id, locator: "2", locatorKind: "chapter" },
  ] };
  const note = { type: "citation", sourceId: V3_SOURCE.id, locatorKind: "paragraph", locator: "7",
    also: [{ sourceId: other.id, locatorKind: "point", locator: "1" }] };
  const { segments, head } = await buildRecordV4([[
    s => s.tr.setDocAttribute("sources", [V3_SOURCE, other]),
    s => s.tr.insert(1, s.schema.nodes.citation!.create(atom)),
    s => s.tr.replaceWith(1, 2, s.schema.nodes.citation!.create({ ...atom, locatorKind: "page" })),
    s => s.tr.insert(2, s.schema.nodes.footnote!.create({ text: "Bilješka", content: [{ type: "text", text: "Bilješka", marks: [] }, note] })),
  ], [
    s => s.tr.delete(2, 3),
  ]], { version: 5 });
  const record = await buildReplayPlayer({ startDocument: REVISION_ZERO_V5_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV5());
  if (!record.ok) throw new Error(record.reason);
  expect(record.total).toBe(6);
  expect(JSON.stringify(record.documentAt(5))).toContain("Bilješka");
  const events = sourceEvents(record, i => i);
  expect(sessionSources(events, [{ first: 1, last: 2 }, { first: 3, last: 6 }])).toEqual([new Set([V3_SOURCE.id, other.id]), new Set()]);
  const host = document.createElement("div");
  const root = createRoot(host);
  const onOpen = vi.fn();
  try {
    act(() => root.render(h(SourceHistory, { record, events, onOpen })));
    const details = host.querySelector("details")!;
    act(() => {
      details.open = true;
      details.dispatchEvent(new Event("toggle"));
    });
    const rows = [...host.querySelectorAll("li")].slice(2);
    expect(rows.map(row => row.textContent?.match(/(čl|str|pogl|st|t)\. \d/u)?.[0])).toEqual([
      "čl. 4", "str. 4", "pogl. 2", "čl. 4", "str. 4", "st. 7", "t. 1", "st. 7", "t. 1",
    ]);
    expect(rows[1]!.textContent).toContain("vidi Drugi ogledni naslov, str. 4 nadalje");
    expect(rows[1]!.textContent).toContain("Autor je izostavljen iz navoda.");
    expect(rows[2]!.textContent).toContain("Izvor na mjestu 3 u navodu");
    expect(rows[3]!.textContent).toContain("prije promjene 1, poslije 0");
    expect(rows[4]!.textContent).toContain("prije promjene 0, poslije 1");
    expect(rows.slice(5).every(row => row.textContent!.includes("Navod u fusnoti"))).toBe(true);
    const button = rows.at(-1)!.querySelector("button")!;
    act(() => button.click());
    expect(onOpen).toHaveBeenCalledWith(button, 6);
  } finally { act(() => root.unmount()); }
});

it("tracks a v4 footnote separately from an identical inline citation without counting changes to its text", async () => {
  const part = { sourceId: V3_SOURCE.id, locator: "14" };
  const note = (text: string, locator: string) => ({
    text, content: [{ type: "text", text, marks: [] }, { type: "citation", sourceId: V3_SOURCE.id, locator }],
  });
  const { segments, head } = await buildRecordV4([[
    s => s.tr.setDocAttribute("sources", [V3_SOURCE]),
    s => s.tr.insert(1, s.schema.nodes.citation!.create(part)),
    s => s.tr.insert(2, s.schema.nodes.footnote!.create(note("Bilješka", "14"))),
  ], [
    s => s.tr.replaceWith(2, 3, s.schema.nodes.footnote!.create(note("Dopuna", "14"))),
  ], [
    s => s.tr.replaceWith(2, 3, s.schema.nodes.footnote!.create(note("Dopuna", "18"))),
  ], [
    s => s.tr.delete(2, 3),
  ]]);
  const record = await buildReplayPlayer({ startDocument: V4_START_JCS, segments, head, resumeDocuments: {} }, createBrowserReplayStepsV4());
  if (!record.ok) throw new Error(record.reason);
  expect(record.total).toBe(6);
  expect(JSON.stringify(record.documentAt(4))).toContain("Dopuna");
  const events = sourceEvents(record, i => i);
  expect(sessionSources(events, [{ first: 1, last: 2 }, { first: 3, last: 6 }])).toEqual([new Set([V3_SOURCE.id]), new Set()]);
  const host = document.createElement("div");
  const root = createRoot(host);
  const onOpen = vi.fn();
  try {
    act(() => root.render(h(SourceHistory, { record, events, onOpen })));
    const details = host.querySelector("details")!;
    act(() => {
      details.open = true;
      details.dispatchEvent(new Event("toggle"));
    });
    const rows = [...host.querySelectorAll("li")].slice(1);
    expect(rows.map(row => row.textContent?.match(/str\. \d+/u)?.[0])).toEqual(["str. 14", "str. 14", "str. 14", "str. 18", "str. 18"]);
    expect(rows[0]!.textContent).not.toContain("Navod u fusnoti");
    expect(rows.slice(1).every(row => row.textContent!.includes("Navod u fusnoti"))).toBe(true);
    for (const [i, step] of [2, 3, 5, 5, 6].entries()) {
      const row = rows[i]!;
      expect(row.textContent).toContain(i === 2 || i === 4 ? "prije promjene 1, poslije 0" : "prije promjene 0, poslije 1");
      const button = row.querySelector("button")!;
      act(() => button.click());
      expect(onOpen).toHaveBeenLastCalledWith(button, step);
    }
  } finally { act(() => root.unmount()); }
});
