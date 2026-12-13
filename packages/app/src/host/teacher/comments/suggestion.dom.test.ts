// @vitest-environment jsdom
// ED-D-PRIJEDLOG: the teacher's proposed text in the new comment form and on a thread card. The calls
// to the server are stand-ins; the texts and ids are invented.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CommentThread, SuggestionCommentOutcome } from "@/client/comments";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { teacherCommentsMessages as t } from "./messages.hr";
import TeacherCommentsPanel from "./TeacherCommentsPanel";

const calls = vi.hoisted(() => ({
  suggestion: vi.fn<(...args: unknown[]) => Promise<SuggestionCommentOutcome>>(),
  revision: vi.fn<(...args: unknown[]) => Promise<SuggestionCommentOutcome>>(),
}));
vi.mock("@/client/comments", async (original) => ({
  ...(await original<typeof import("@/client/comments")>()),
  createSuggestionComment: calls.suggestion,
  createRevisionComment: calls.revision,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const QUOTE = "izmišljeni navod";
const ANCHOR = { nodeId: "n1" as never, quote: QUOTE, prefix: "", suffix: "", startHint: 0, endHint: QUOTE.length };
const S = "cccccccc-0000-4000-8000-000000000001";

let root: Root | null = null;
let host: HTMLElement | null = null;

const render = async ({ missing = false, draft = ANCHOR, placed = [] as PlacedThread[], onDraftDone = () => undefined }: {
  missing?: boolean; draft?: typeof ANCHOR | null; placed?: PlacedThread[]; onDraftDone?: () => void;
} = {}) => {
  host ??= document.body.appendChild(document.createElement("div"));
  root ??= createRoot(host);
  await act(async () => {
    root!.render(createElement(TeacherCommentsPanel, {
      documentId: "d1", outcome: { kind: "ok", threads: placed.map((p) => p.thread) }, placed, nodeOrder: [], draft, revision: 3,
      locate: missing ? () => null : undefined, current: () => true, onReload: () => undefined, onDraftDone, onShow: () => undefined,
    }));
  });
};
const form = () => host!.querySelector("form")!;
/** The field whose label is `label`, found the way a screen reader names it. */
const field = (label: string) => {
  const tag = [...form().querySelectorAll("label")].find((l) => l.textContent?.includes(label))!;
  return (tag.htmlFor ? document.getElementById(tag.htmlFor) : tag.querySelector("input, textarea")) as HTMLInputElement | HTMLTextAreaElement;
};
const type = async (label: string, value: string) => {
  const input = field(label);
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const submit = () => [...form().querySelectorAll("button")].find((b) => b.getAttribute("type") === "submit") as HTMLButtonElement;
const send = async () => { await act(async () => { submit().click(); }); };
const alert = () => form().querySelector("[role=alert]")?.textContent ?? null;

beforeEach(() => { calls.suggestion.mockReset(); calls.revision.mockReset(); });
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

describe("the proposed text in the new comment (ED-D-PRIJEDLOG)", () => {
  it("sends a comment without a proposal as before", async () => {
    calls.revision.mockResolvedValue("ok");
    const done = vi.fn();
    await render({ onDraftDone: done });
    expect(submit().disabled).toBe(true);
    await type(t.newLabel, "Pojasnite odabir.");
    await send();
    expect(calls.revision).toHaveBeenCalledWith("d1", "Pojasnite odabir.", ANCHOR, 3, expect.any(Function));
    expect(calls.suggestion).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalledOnce();
  });

  it("a proposal alone may be sent; the comment then carries the prototype's text", async () => {
    calls.suggestion.mockResolvedValue("ok");
    await render();
    await type(t.suggestion.label, "  drugi izmišljeni navod ");
    expect(submit().disabled).toBe(false);
    await send();
    // Only blank text is no proposal: anything else goes as written.
    expect(calls.suggestion).toHaveBeenCalledWith("d1", t.suggestion.body, ANCHOR, 3, "  drugi izmišljeni navod ", expect.any(Function));
    expect(calls.revision).not.toHaveBeenCalled();
  });

  it("sends the written comment with the proposal", async () => {
    calls.suggestion.mockResolvedValue("ok");
    await render();
    await type(t.newLabel, "Precizniji izraz.");
    await type(t.suggestion.label, "drugi navod");
    await send();
    expect(calls.suggestion).toHaveBeenCalledWith("d1", "Precizniji izraz.", ANCHOR, 3, "drugi navod", expect.any(Function));
  });

  it("a blank proposal is no proposal: nothing to send", async () => {
    await render();
    await type(t.suggestion.label, "   ");
    expect(submit().disabled).toBe(true);
  });

  it("says why a proposal was refused, and keeps the form", async () => {
    await render();
    await type(t.suggestion.label, "drugi navod");
    calls.suggestion.mockResolvedValueOnce("conflict");
    await send();
    expect(alert()).toBe(t.suggestion.errors.conflict);
    calls.suggestion.mockResolvedValueOnce("invalid");
    await send();
    expect(alert()).toBe(t.suggestion.errors.invalid);
    expect(field(t.suggestion.label).value).toBe("drugi navod");
  });

  it("keeps a draft when a publication removes the quote but blocks sending to that stale location", async () => {
    await render();
    await type(t.newLabel, "Precizniji izraz.");
    await render({ missing: true });
    expect(form().textContent).toContain(t.missingSelection);
    expect(submit().disabled).toBe(true);
    await act(async () => { form().dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(calls.revision).not.toHaveBeenCalled();
    await render({ draft: { ...ANCHOR, quote: "drugi navod" } });
    expect(field(t.newLabel).value).toBe("Precizniji izraz.");
    expect(submit().disabled).toBe(false);
  });

  it("keeps the written draft when the selection moves to another paragraph, and sends it there", async () => {
    calls.suggestion.mockResolvedValue("ok");
    const other = { ...ANCHOR, nodeId: "n2" as never, quote: "drugi odlomak", endHint: 13 };
    await render();
    await type(t.newLabel, "Pojasnite odabir.");
    await type(t.suggestion.label, "drugi navod");
    await render({ draft: other });
    expect(field(t.newLabel).value).toBe("Pojasnite odabir.");
    expect(field(t.suggestion.label).value).toBe("drugi navod");
    await send();
    expect(calls.suggestion).toHaveBeenCalledWith("d1", "Pojasnite odabir.", other, 3, "drugi navod", expect.any(Function));
  });

  it("a refused comment without a proposal keeps the general message", async () => {
    calls.revision.mockResolvedValue("invalid");
    await render();
    await type(t.newLabel, "Pojasnite odabir.");
    await send();
    expect(alert()).toBe(messagesHr.teacherComments.errors.invalid);
  });
});

describe("the proposed text on a thread card", () => {
  const placedWith = (state: "pending" | "accepted" | "rejected"): PlacedThread => ({
    thread: {
      id: "t1", number: 1, state: "open", revision: null, anchor: ANCHOR,
      comments: [{ id: "c1", role: "teacher", isOwn: true, body: "Precizniji izraz.", createdWindow: "2026-11-20T10:05:00.000Z", deletedWindow: null }],
      suggestion: { id: S, text: "drugi navod", state },
    } as unknown as CommentThread,
    range: null, pending: true,
  });

  it("shows the marked text struck out, the proposal and what the student decided", async () => {
    for (const [state, note] of [["pending", null], ["accepted", t.suggestion.accepted], ["rejected", t.suggestion.rejected]] as const) {
      await render({ draft: null, placed: [placedWith(state)] });
      const box = host!.querySelector(`article [data-suggestion="${state}"]`)!;
      expect(box.querySelector("del")?.textContent).toBe(QUOTE);
      expect(box.querySelector("ins")?.textContent).toBe("drugi navod");
      if (note === null) {
        expect(box.textContent).not.toContain(t.suggestion.accepted);
        expect(box.textContent).not.toContain(t.suggestion.rejected);
      } else expect(box.textContent).toContain(note);
    }
  });
});

// V11-PREMJESTENO-WEB: the earlier submitted place is offered only where the text is gone.
describe("a thread whose text is gone", () => {
  const thread = { id: "t2", number: 2, state: "open", revision: 3, anchor: ANCHOR,
    comments: [{ id: "c2", role: "teacher", isOwn: true, body: "Izmišljena primjedba.", createdWindow: "2026-11-20T10:05:00.000Z", deletedWindow: null }],
  } as unknown as CommentThread;
  const earlier = () => host!.querySelector("article [data-earlier-place]");

  it("offers the earlier submitted version only when unplaced, not when placed or still pending", async () => {
    await render({ draft: null, placed: [{ thread, range: null, pending: false }] });
    expect(earlier()).not.toBeNull();
    await render({ draft: null, placed: [{ thread, range: { nodeId: "n1" as never, start: 0, end: 3 }, pending: false }] });
    expect(earlier()).toBeNull();
    await render({ draft: null, placed: [{ thread, range: null, pending: true }] });
    expect(earlier()).toBeNull();
  });
});
