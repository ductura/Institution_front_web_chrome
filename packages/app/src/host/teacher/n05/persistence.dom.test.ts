// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { DEMO_FAST_PATH } from "../../../../../../src/lib/i18n/demo-fast-path.hr";
import { FastPathBody } from "./FastPathPage";
import { appendNote, confirmReview, inspect, readNotes, type PrivateNote } from "./review";

vi.mock("./review", () => ({
  inspect: vi.fn(), confirmReview: vi.fn(), readNotes: vi.fn(), appendNote: vi.fn(),
}));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

it("restores a reviewed submission, keeps notes private to each work and preserves the newer draft on a late reply", async () => {
  const submitted = DEMO_FAST_PATH.find(s => s.work === "submitted" && s.record)!;
  const second = { ...submitted, id: "another", documentId: "another-work" };
  const host = document.createElement("div");
  const root = createRoot(host);
  const render = async (student: string) => {
    await act(async () => root.render(h(FastPathBody, {
      students: [submitted, second], student, assignmentId: "test", hrefOf: (path: string) => path,
    })));
  };
  const stamp = { revision: 1, reviewedAt: "2026-01-01T10:00:00.000Z" };
  vi.mocked(inspect).mockImplementation(async id => id === submitted.documentId ? stamp : { ...stamp, reviewedAt: null });
  vi.mocked(confirmReview).mockResolvedValue(stamp);
  vi.mocked(readNotes).mockResolvedValue([]);
  let resolve!: (note: PrivateNote) => void;
  vi.mocked(appendNote).mockReturnValue(new Promise<PrivateNote>(done => { resolve = done; }));
  const mark = () => host.querySelector<HTMLButtonElement>("button[aria-pressed]")!;
  const field = () => host.querySelector<HTMLTextAreaElement>("textarea")!;
  const type = (text: string) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field(), text);
    field().dispatchEvent(new Event("input", { bubbles: true }));
  });
  const openNotes = async () => {
    const details = [...host.querySelectorAll("details")].find(d => d.querySelector("summary")?.textContent?.startsWith("Moje bilješke"))!;
    await act(async () => {
      details.open = true;
      details.dispatchEvent(new Event("toggle"));
    });
  };
  try {
    await render(submitted.id);
    expect(mark().disabled).toBe(true);
    expect(readNotes).not.toHaveBeenCalled();
    await openNotes();
    type("Prvi nacrt");
    await act(async () => host.querySelector<HTMLButtonElement>("details[open] button")!.click());
    expect(appendNote).toHaveBeenCalledWith(submitted.documentId, "Prvi nacrt");
    await render(second.id);
    expect(mark().disabled).toBe(false);
    await openNotes();
    expect(field().value).toBe("");
    await act(async () => mark().click());
    expect(confirmReview).toHaveBeenCalledWith("test", second, 1, expect.any(Function));
    expect(mark().disabled).toBe(true);
    await render(submitted.id);
    expect(field().value).toBe("Prvi nacrt");
    type("Novi nacrt");
    await act(async () => { resolve({ id: "note1", text: "Prvi nacrt", createdAt: stamp.reviewedAt }); });
    expect(field().value).toBe("Novi nacrt");
  } finally { act(() => root.unmount()); }
});
