// @vitest-environment jsdom
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { REVISION_ZERO_NODE_ID } from "@/domain/document/revision-zero";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { eventMessages } from "../event.messages.hr";
import { Milestones } from "./Milestones";

it.each(["observed", "imported", null] as const)("shows %s evidence on the first text only when known", (kind) => {
  const start = () => ({ type: "doc", content: [{ type: "paragraph", attrs: { nodeId: REVISION_ZERO_NODE_ID } }] });
  const change: ReplayPlayerChange = {
    index: 1, segment: 0, blockIds: [REVISION_ZERO_NODE_ID], kind: "insert",
    source: kind === "observed" ? "editor" : kind === "imported" ? "import" as ReplayPlayerChange["source"] : "unattributed",
    ...(kind && { evidenceKind: kind }),
  };
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(createElement(Milestones, {
    player: {
      ok: true, end: "complete", total: 1, entries: [{ entry: "change", change }],
      documentAt: start, documentBefore: start, paragraphHistory: () => [],
    },
    spans: [], texts: new Map([[1, { inserted: "Početak." }]]),
    sent: new Map([[1, 1]]), submissions: [], onOpen: () => {},
  }));
  const first = host.querySelector('[data-moment="text"]');
  expect(first?.querySelector("strong")?.textContent).toBe(`Prvi tekst (${kind ? messagesHr.summary.evidenceKinds[kind] : "razina dokaza nije zabilježena"})`);
  expect(first?.getAttribute("aria-description")).toBe(eventMessages.level(kind ?? undefined));
  expect(first?.querySelector("strong span")?.getAttribute("aria-hidden")).toBe("true");
  expect(host.querySelector('[data-moment="submission"]')?.getAttribute("aria-description")).toBeNull();
});

it.each(["paragraph", "table", "heading", "missing", "duplicate"])("checks both blocks of one candidate in the selected document: %s", (type) => {
  const ids = [REVISION_ZERO_NODE_ID, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"];
  const reads: number[] = [];
  const entries = [0, 1, 0].map((block, i) => ({
    entry: "change" as const, change: {
      index: i + 1, sequence: i + 1, segment: 0, blockIds: [ids[block]!], kind: "insert" as const, source: "editor" as const,
    },
  }));
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(createElement(Milestones, {
    player: {
      ok: true, end: "complete", total: 3, entries,
      documentAt: index => {
        reads.push(index);
        const a = { type: "paragraph", attrs: { nodeId: ids[0]! } };
        if (index === 0 || type === "missing") return { type: "doc", content: [a] };
        const b = { type: type === "duplicate" ? "paragraph" : type, attrs: { nodeId: ids[1]! } };
        return { type: "doc", content: type === "duplicate" ? [a, b, a] : [a, b] };
      },
      documentBefore: () => null, paragraphHistory: () => [],
    },
    spans: [], texts: new Map(entries.map(({ change }) => [change.index, { inserted: "Tekst" }])),
    sent: new Map(), submissions: [], onOpen: () => {},
  }));
  const button = host.querySelector('[data-moment="return"]');
  if (type === "paragraph") {
    expect(button?.querySelector("strong")?.textContent).toBe("Ponovna izmjena odlomka (izvedeno)");
    expect(button?.querySelector("strong span")?.getAttribute("aria-hidden")).toBe("true");
    expect(button?.getAttribute("aria-description")).toBe("Izvedeno iz redoslijeda izmjena dvaju odlomaka.");
    expect(button?.textContent).toContain("Promjena 3");
  } else expect(button).toBeNull();
  expect(reads).toEqual([0, 3]);
});
