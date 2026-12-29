// @vitest-environment jsdom
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { ReplayContents } from "./ReplayContents";
import type { RecordPlayer } from "./replay-contents";

it("does not fetch text or invent a format or counts for steps without event coordinates", () => {
  const unexpected = vi.fn((): never => { throw new Error("text read"); });
  const record: RecordPlayer = {
    ok: true, end: "complete", total: 1,
    entries: [{ entry: "change", change: { index: 1, segment: 0, blockIds: [], kind: "insert", source: "editor", stepsNotReceived: true } }],
    documentAt: unexpected, documentBefore: unexpected, paragraphHistory: unexpected,
  };
  const page = renderToStaticMarkup(h(ReplayContents, { record }));
  expect(page).toContain("Događaji s koracima: nepoznato. Praznine: 0");
  expect(page).toContain("Format koraka: nepoznat.");
  expect(page).toContain("Brojevi događaja po sloju nisu poznati.");
  expect(page).toContain("Uređaj je prijavio");
  expect(page).not.toContain("<dd>");
  expect(unexpected).not.toHaveBeenCalled();
});
