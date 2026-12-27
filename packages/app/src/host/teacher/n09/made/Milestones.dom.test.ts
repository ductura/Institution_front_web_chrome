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
  expect(first?.querySelector("strong")?.textContent).toBe(kind ? `Prvi tekst (${messagesHr.summary.evidenceKinds[kind]})` : "Prvi tekst");
  expect(first?.getAttribute("aria-description")).toBe(kind ? eventMessages.level(kind) : null);
  expect(first?.querySelector("strong span")?.getAttribute("aria-hidden")).toBe(kind ? "true" : undefined);
  expect(host.querySelector('[data-moment="submission"]')?.getAttribute("aria-description")).toBeNull();
});
