// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { momentQuestionsHr as t } from "./messages.hr";
import MomentQuestions, { type MomentPort } from "./MomentQuestions";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const summary = { sessions: { count: 0, items: [] }, pastes: { listedAboveCharacters: 200, smallerCount: 0, listed: [{ at: { from: "2026-11-02T09:00:00.000Z", to: "2026-11-02T09:00:00.000Z" }, characters: 900 }] }, gaps: { items: [] }, recordState: "complete" };
const port = (details: unknown) => ({
  summary: vi.fn(async () => ({ kind: "ok", summary })),
  details: vi.fn(async () => details),
}) as unknown as MomentPort;

const roots: (() => void)[] = [];
afterEach(() => { roots.splice(0).forEach((done) => done()); });

async function open(reader: MomentPort, replayHref: string | null) {
  const node = document.body.appendChild(document.createElement("div"));
  const root = createRoot(node);
  roots.push(() => { act(() => root.unmount()); node.remove(); });
  await act(async () => root.render(h(MomentQuestions, { port: reader, documentId: "d", replayHref, note: t.intro })));
  expect(reader.summary).not.toHaveBeenCalled();
  await act(async () => node.querySelector("button")!.click());
  return node;
}

describe("questions from the record on the page", () => {
  it("reads when asked and links each question to its moment", async () => {
    const node = await open(port({ kind: "ok", summary, details: { activeEditingMinutes: 1, keyEvents: [] } }), "/r");
    expect(node.textContent).toContain("900 znakova");
    expect(node.querySelector("a")!.getAttribute("href")).toBe("/r?mjesto=2026-11-02T09%3A00%3A00.000Z");
  });

  it("shows no shorter list when a part of the record was not read", async () => {
    const node = await open(port({ kind: "unavailable" }), null);
    expect(node.textContent).toContain(t.unavailable);
    expect(node.querySelector("li")).toBeNull();
  });
});
