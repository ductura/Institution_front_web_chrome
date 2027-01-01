// @vitest-environment jsdom
// R-61, R-201: a claim read out of the record says how it is known, and a view made from the record says that it is made.
import { act, createElement as h, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import type { ReplayEvidenceKind } from "@/client/replay-record/replay-timeline";

import { displayMessages as d } from "./display.messages.hr";
import { eventMessages } from "./event.messages.hr";
import { RemovedParagraphs } from "./made/RemovedParagraphs";
import { SourceHistory, sourceEvents } from "./made/SourceHistory";
import { madeMessages as m } from "./made/messages.hr";
import { SentenceTrail } from "./SentenceTrail";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
const render = (node: ReactNode): HTMLElement => {
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
};
const open = (host: HTMLElement) => act(() => {
  const details = host.querySelector("details")!;
  details.open = true;
  details.dispatchEvent(new Event("toggle"));
});
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ""; });

const ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
// A change without a recorded level says so, and is never shown as observed.
const kinds: (ReplayEvidenceKind | undefined)[] = ["observed", "imported", undefined];

it.each(kinds)("a removed paragraph: %s", (evidenceKind) => {
  const node = (nodeId: string) => ({ type: "paragraph", attrs: { nodeId }, content: [{ type: "text", text: "Ogledni odlomak." }] });
  const props = {
    changes: [{ index: 1, evidenceKind }], first: 1, last: 1, onOpen: vi.fn(),
    histories: new Map([[ID, [{ entry: "change", index: 1, before: "Ogledni odlomak.", after: null }]]]),
    player: { documentBefore: () => ({ type: "doc", content: [node(ID), node(OTHER)] }), documentAt: () => ({ type: "doc", content: [node(OTHER)] }) },
  } as unknown as Parameters<typeof RemovedParagraphs>[0];
  const host = render(h(RemovedParagraphs, props));
  open(host);
  expect(host.querySelectorAll("li")).toHaveLength(1);
  expect(host.querySelector("li")!.textContent!.includes("Vrsta dokaza")).toBe(evidenceKind !== undefined);
  expect(host.querySelector("li")!.textContent).toContain(eventMessages.level(evidenceKind));
});

it.each(kinds)("a source added to the work: %s", (evidenceKind) => {
  const record = {
    entries: [{ entry: "change", change: { index: 1, sourceChanges: { added: ["s"], removed: [] }, evidenceKind } }],
    documentAt: () => ({ sources: [{ id: "s", title: "Ogledni izvor" }] }), documentBefore: () => ({ sources: [] }),
  } as unknown as Parameters<typeof SourceHistory>[0]["record"];
  const host = render(h(SourceHistory, { record, events: sourceEvents(record, (step) => step), onOpen: vi.fn() }));
  open(host);
  expect(host.querySelector("li button")!.textContent).toBe(m.sourceAction(1, true, 1));
  const row = host.querySelector("li")!;
  expect(row.textContent!.includes("Vrsta dokaza")).toBe(evidenceKind !== undefined);
  expect([...row.querySelectorAll("small")].map(note => note.textContent)).toEqual([eventMessages.level(evidenceKind), eventMessages.noArrival]);
});

it("a step of one sentence takes the level the replay gives for that change", () => {
  const history = [{ entry: "change", index: 4, kind: "insert", source: "paste", before: null, after: "Ogledna rečenica.", removed: "", inserted: "Ogledna rečenica." }] as ParagraphHistoryEntry[];
  const levelOf = vi.fn((_: unknown): string | null => eventMessages.level("imported"));
  const host = render(h(SentenceTrail, { text: "Ogledna rečenica.", history, at: 4, onJump: vi.fn(), levelOf }));
  act(() => host.querySelector("button")!.click());
  expect(host.textContent).toContain(d.sentenceTitle);
  expect(host.querySelector("[aria-live]")!.textContent).toContain(eventMessages.level("imported"));
  expect(levelOf).toHaveBeenCalledWith(history[0]);
});

it.each([true, false])("limits journal advice to the article as recorded at the visible step, added=%s", added => {
  const sources = (n: number, type: string) => ({ attrs: { sources: [{ id: "s" + n, type, title: "Ogledni izvor" }] } });
  const record = {
    entries: Array.from({ length: 31 }, (_, i) => ({ entry: "change", change: { index: i + 1,
      sourceChanges: { added: added ? ["s" + (i + 1)] : [], removed: added ? [] : ["s" + (i + 1)] } } })),
    documentAt: (n: number) => sources(n, added === (n === 31) ? "article" : "book"),
    documentBefore: (n: number) => sources(n, added !== (n === 31) ? "article" : "book"),
  } as unknown as Parameters<typeof SourceHistory>[0]["record"];
  const host = render(h(SourceHistory, { record, events: sourceEvents(record, step => step), onOpen: vi.fn() }));
  open(host);
  expect(host.querySelectorAll("li")).toHaveLength(30);
  expect(host.textContent).not.toContain(m.articleScope);
  act(() => host.querySelector<HTMLButtonElement>("details > button")!.click());
  expect(host.querySelectorAll("li")).toHaveLength(31);
  expect(host.textContent).toContain(m.articleScope);
  expect(host.textContent).not.toContain("Rad je povučen.");
});

it.each(["article", "book"])("uses the source type at the citation, even when it later changed from %s", type => {
  const sources = (kind: string) => ({ attrs: { sources: [{ id: ID, type: kind, title: "Ogledni izvor" }] } });
  const record = {
    entries: [
      { entry: "change", change: { index: 1, citationChanges: [{ sourceId: ID, beforeCount: 0, afterCount: 1 }] } },
      { entry: "change", change: { index: 2 } },
    ],
    documentAt: (n: number) => sources(n === 1 ? type : type === "article" ? "book" : "article"),
  } as unknown as Parameters<typeof SourceHistory>[0]["record"];
  const host = render(h(SourceHistory, { record, events: sourceEvents(record, () => 2), onOpen: vi.fn() }));
  open(host);
  expect(host.querySelector("li")!.textContent).toContain("Ogledni izvor");
  expect(host.textContent!.includes(m.articleScope)).toBe(type === "article");
});
