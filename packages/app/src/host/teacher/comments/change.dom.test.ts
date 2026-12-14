// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import type { CommentThread } from "@/client/comments";
import { createTextAnchor } from "@/domain/collaboration";
import { readEarlierPlace } from "../../editor/comments/earlier-place";
import { CommentChange, ReviewTextProvider } from "./CommentChange";

vi.mock("../../editor/comments/earlier-place", () => ({ readEarlierPlace: vi.fn() }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const id = "22222222-2222-4222-8222-222222222221" as never;
const quote = "Izmišljeni navod";
const entry = { id: "c1", role: "teacher", body: "Dopuni.", isOwn: true, createdWindow: "2026-11-20T10:00:00Z", deletedWindow: null } as const;
const thread: CommentThread = {
  id: "t1", number: 1, revision: 3, state: "open", comments: [entry],
  anchor: createTextAnchor({ nodeId: id, nodeText: quote, start: 0, end: quote.length }),
};
const found = { kind: "found", revision: 3, before: "", quote, after: "" } as const;
const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;
function render(text = quote, nodeId = id, edition: number | "live" = "live", documentId = "rad") {
  act(() => root.render(h(ReviewTextProvider, {
    documentId, edition, children: h(CommentChange, { thread }),
    doc: { schemaVersion: 1, nodes: [{ type: "paragraph", id: nodeId, children: [{ type: "text", text, marks: [] }] }] },
  })));
}
const click = async () => act(async () => host.querySelector("button")!.click());
beforeEach(() => { root = createRoot(host); });
afterEach(() => {
  act(() => root.unmount());
  vi.resetAllMocks();
});

it("never matches identical text in a different block or compares backwards", async () => {
  render(quote, id, 2);
  expect(host.querySelector("button")).toBeNull();
  render(quote, "other" as never);
  await click();
  expect(host.textContent).toContain("nema odlomka");
  expect(readEarlierPlace).not.toHaveBeenCalled();
});

it("retries an unavailable read and updates the comparison with the displayed text", async () => {
  vi.mocked(readEarlierPlace).mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValueOnce(found);
  render();
  await click();
  expect(host.querySelector("ins")).toBeNull();
  await act(async () => host.querySelectorAll("button")[1]!.click());
  expect(host.textContent).toContain("nije se promijenio");
  render("Novi navod");
  expect(host.querySelector("ins")?.textContent).toContain("Novi");
  expect(readEarlierPlace).toHaveBeenCalledTimes(2);
  render(quote, id, "live", "drugi");
  expect(host.querySelector("ins")).toBeNull();
  expect(host.querySelector("button")?.getAttribute("aria-expanded")).toBe("false");
});
