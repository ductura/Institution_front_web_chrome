// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { momentQuestionsHr as t } from "./messages.hr";
import MomentQuestions, { type MomentPort } from "./MomentQuestions";
import type { RecordMoment } from "./questions";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const port = (moments: readonly RecordMoment[] | null) => ({ moments: vi.fn(async () => moments) });

const roots: (() => void)[] = [];
afterEach(() => { roots.splice(0).forEach((done) => done()); });

async function open(reader: MomentPort, replayHref: string | null) {
  const node = document.body.appendChild(document.createElement("div"));
  const root = createRoot(node);
  roots.push(() => { act(() => root.unmount()); node.remove(); });
  await act(async () => root.render(h(MomentQuestions, { port: reader, documentId: "d", replayHref, note: t.intro })));
  expect(reader.moments).not.toHaveBeenCalled();
  await act(async () => node.querySelector("button")!.click());
  return node;
}

describe("questions from the record on the page", () => {
  it("reads when asked and links each question to its moment", async () => {
    const node = await open(port([{ kind: "paste", at: "2026-11-02T09:00:00.000Z", characters: 900 }]), "/r");
    expect(node.textContent).toContain("900 znakova");
    expect(node.querySelector("a")!.getAttribute("href")).toBe("/r?mjesto=2026-11-02T09%3A00%3A00.000Z");
  });

  it("shows no shorter list when a part of the record was not read", async () => {
    const node = await open(port(null), null);
    expect(node.textContent).toContain(t.unavailable);
    expect(node.querySelector("li")).toBeNull();
  });
});
