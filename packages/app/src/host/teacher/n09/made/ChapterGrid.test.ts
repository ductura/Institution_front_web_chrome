import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

import type { DocumentNodeV3 } from "@/domain/document";
import { groupSessions } from "../../../shared/session-groups/groups";
import { chapterHomes, chapterRows } from "../chapter-tracks";
import { ChapterGrid } from "./ChapterGrid";
import { gridRows, sessionColumns } from "./grid";

it("counts a shared change once per chapter, even across several blocks, and each session once in the open row", () => {
  const block = (id: string, title?: string): DocumentNodeV3 => ({
    id: id as DocumentNodeV3["id"], children: [{ type: "text", text: title ?? "Tekst", marks: [] }],
    ...(title ? { type: "heading", level: 1 } : { type: "paragraph" }),
  });
  const spans = [
    { number: 1, first: 1, last: 2, startedAt: "2026-10-14T10:00:00Z", endedAt: "2026-10-14T10:10:00Z" },
    { number: 2, first: 3, last: 3, startedAt: "2026-10-16T10:00:00Z", endedAt: "2026-10-16T10:10:00Z" },
  ];
  const input = {
    nodes: [block("h1", "Uvod"), block("a"), block("b"), block("h2", "Kraj"), block("c")],
    changes: [["a", "b", "h2", "c"], ["b"], ["a"]].map((blockIds, i) => ({ index: i + 1, segment: i, blockIds })),
    spans, kinds: new Map(), histories: new Map(), sent: new Map(), blocksBefore: () => null, blocksAt: () => null,
  };
  const homes = chapterHomes(input), chapters = chapterRows(input, homes);
  expect(chapters.map(({ label, steps, sessions }) => [label, steps, sessions])).toEqual([
    ["Uvod", [1, 2, 3], [1, 2]], ["Kraj", [1], [1]],
  ]);

  const { groups } = groupSessions(spans.map((s) => s.startedAt));
  const rows = gridRows(input, chapters, homes.rowOf, groups), columns = sessionColumns(input, groups);
  const show = (open: string) => renderToStaticMarkup(createElement(ChapterGrid, {
    rows, columns, session: true, chosen: null, open, kept: null,
    onToggle: vi.fn(), onOpen: vi.fn(), onPlay: vi.fn(), onText: vi.fn(),
  }));
  const first = show(chapters[0]!.value);
  expect(first).toContain("2 sesije, 3 promjene. Nastajalo u sesijama 1 i 2.");
  expect(first).toContain('aria-label="Uvod, Sesija 1: 2 promjene"');
  expect(first).toContain('aria-label="Uvod, Sesija 2: 1 promjena"');
  const last = show(chapters[1]!.value);
  expect(last).toContain("1 sesija, 1 promjena. Nastalo u sesiji 1.");
  expect(last).toContain('aria-label="Kraj, Sesija 1: 1 promjena"');
  expect(last).not.toContain("Kraj, Sesija 2:");
});
