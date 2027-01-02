// @vitest-environment jsdom
// ED-D-PRIJEDLOG: the teacher's proposed text in the new comment form and on a thread card. The calls
// to the server are stand-ins; the texts and ids are invented.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CommentThread, ReplyOutcome, SuggestionCommentOutcome } from "@/client/comments";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { PlanContext } from "../n06/PlanContext";
import { commentBankMessages as bankText } from "../comment-bank/messages.hr";
import { teacherCommentsMessages as t } from "./messages.hr";
import { commentDrafts, type CommentDrafts } from "./comment-drafts";
import TeacherCommentsPanel from "./TeacherCommentsPanel";

const calls = vi.hoisted(() => ({
  reply: vi.fn<(...args: unknown[]) => Promise<ReplyOutcome>>(),
  change: vi.fn<(...args: unknown[]) => Promise<ReplyOutcome>>(),
  suggestion: vi.fn<(...args: unknown[]) => Promise<SuggestionCommentOutcome>>(),
  revision: vi.fn<(...args: unknown[]) => Promise<SuggestionCommentOutcome>>(),
}));
vi.mock("@/client/comments", async (original) => ({
  ...(await original<typeof import("@/client/comments")>()),
  replyComment: calls.reply, changeThreadState: calls.change,
  createSuggestionComment: calls.suggestion,
  createRevisionComment: calls.revision,
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

HTMLDialogElement.prototype.showModal ??= function () { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function () { this.removeAttribute("open"); };
const QUOTE = "ogledni navod";
const ANCHOR = { nodeId: "n1" as never, quote: QUOTE, prefix: "", suffix: "", startHint: 0, endHint: QUOTE.length };
const S = "cccccccc-0000-4000-8000-000000000001";

let root: Root | null = null;
let host: HTMLElement | null = null;

const render = async ({ documentId = "d1", forms, replayHref, missing = false, draft = ANCHOR, revision = 3, commentState, refreshRevision, placed = [] as PlacedThread[], onDraftDone = () => undefined, omitCreated }: {
  documentId?: string;
  forms?: CommentDrafts;
  replayHref?: string;
  revision?: number | null;
  commentState?: import("@/client/shown-versions").CommentState;
  refreshRevision?: () => void;
  omitCreated?: (threadId: string) => void;
  missing?: boolean; draft?: typeof ANCHOR | null; placed?: PlacedThread[]; onDraftDone?: () => void;
} = {}) => {
  host ??= document.body.appendChild(document.createElement("div"));
  root ??= createRoot(host);
  await act(async () => {
    const panel = createElement(TeacherCommentsPanel, {
      documentId, forms, replayHref, outcome: { kind: "ok", threads: placed.map((p) => p.thread) }, placed, nodeOrder: [
        { id: S as never, type: "paragraph", children: [{ type: "text", text: "  " + QUOTE + " ", marks: [] }] },
      ], draft, revision, commentState, refreshRevision,
      locate: missing ? () => null : undefined, current: () => true, onReload: () => undefined, onDraftDone, onShow: () => undefined,
    });
    root!.render(omitCreated ? createElement(PlanContext.Provider,
      { value: { included: () => true, toggle: vi.fn(), omitCreated } }, panel) : panel);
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
const category = () => field(bankText.kindFilter) as unknown as HTMLSelectElement;
const chooseKind = (kind: string) => act(async () => {
  category().value = kind;
  category().dispatchEvent(new Event("change", { bubbles: true }));
});
const submit = () => [...form().querySelectorAll("button")].find((b) => b.getAttribute("type") === "submit") as HTMLButtonElement;
const send = async () => { await act(async () => { submit().click(); }); };
const alert = () => form().querySelector("[role=alert]")?.textContent ?? null;

beforeEach(() => { calls.reply.mockReset(); calls.change.mockReset(); calls.suggestion.mockReset(); calls.revision.mockReset(); });
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = null; host = null; });

describe("the proposed text in the new comment (ED-D-PRIJEDLOG)", () => {
  it("keeps the draft while the revision is unknown and publishes only on explicit retry after confirmation", async () => {
    calls.revision.mockResolvedValue("ok");
    const done = vi.fn();
    await render({ onDraftDone: done });
    await type(t.newLabel, "Pojasnite odabir.");
    await chooseKind("must");
    await render({ revision: null, onDraftDone: done });
    await send();
    expect(calls.revision).not.toHaveBeenCalled();
    expect(calls.suggestion).not.toHaveBeenCalled();
    expect(done).not.toHaveBeenCalled();
    await render({ revision: 4, onDraftDone: done });
    expect(field(t.newLabel).value).toBe("Pojasnite odabir.");
    expect(category().value).toBe("must");
    expect(calls.revision).not.toHaveBeenCalled();
    expect(submit().disabled).toBe(true);
    await act(async () => [...form().querySelectorAll("button")].find(b => b.textContent === t.confirmVersion(4))!.click());
    expect(calls.revision).not.toHaveBeenCalled();
    await send();
    expect(calls.revision).toHaveBeenCalledExactlyOnceWith("d1", "Pojasnite odabir.", ANCHOR, 4,
      expect.any(Function), undefined, undefined, "must");
    expect(calls.suggestion).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalledOnce();
  });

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

  it("sends an explicitly selected inline kind alongside the suggestion and keeps both when refused", async () => {
    calls.suggestion.mockResolvedValueOnce("invalid").mockResolvedValueOnce("ok");
    await render();
    expect(category().value).toBe("");
    await chooseKind("must");
    await type(t.suggestion.label, "Izmjena");
    await send();
    expect(calls.suggestion).toHaveBeenCalledExactlyOnceWith("d1", t.suggestion.body, ANCHOR, 3,
      "Izmjena", expect.any(Function), undefined, undefined, "must");
    expect(category().value).toBe("must");
    expect(field(t.suggestion.label).value).toBe("Izmjena");
    await send();
    expect(calls.suggestion.mock.calls[1]?.at(-1)).toBe("must");
    expect(calls.revision).not.toHaveBeenCalled();
  });

  it("requires a replacement on a shared revision and sends the proposal with its binding", async () => {
    calls.suggestion.mockResolvedValue("ok");
    const commentState = { documentId: "d1", revision: 3, hash: "a".repeat(64), submitted: false, shared: true } as const;
    await render({ commentState });
    await type(t.newLabel, "Pojasnite odabir.");
    expect(submit().disabled).toBe(true);
    await send();
    expect(calls.revision).not.toHaveBeenCalled();
    await type(t.suggestion.label, "Izmjena");
    await send();
    expect(calls.suggestion).toHaveBeenCalledExactlyOnceWith("d1", "Pojasnite odabir.", ANCHOR, 3,
      "Izmjena", expect.any(Function), { commentState });
  });

  it("a proposal alone may be sent; the comment then carries the prototype's text", async () => {
    calls.suggestion.mockResolvedValue("ok");
    await render();
    await type(t.suggestion.label, "  drugi ogledni navod ");
    expect(submit().disabled).toBe(false);
    await send();
    // Only blank text is no proposal: anything else goes as written.
    expect(calls.suggestion).toHaveBeenCalledWith("d1", t.suggestion.body, ANCHOR, 3, "  drugi ogledni navod ", expect.any(Function));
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
    comments: [{ id: "c2", role: "teacher", isOwn: true, body: "Ogledna primjedba.", createdWindow: "2026-11-20T10:05:00.000Z", deletedWindow: null }],
  } as unknown as CommentThread;
  const earlier = () => host!.querySelector("article [data-earlier-place]");

  it("links only the matching placed paragraph on a live work", async () => {
    const replayHref = "/nastavnik/rad/d1/reprodukcija";
    const note = { ...thread, anchor: { ...ANCHOR, nodeId: S as never } };
    const placed = [{ thread: note, range: { nodeId: S as never, start: 2, end: 2 + QUOTE.length }, pending: false }];
    const link = () => host!.querySelector("a[data-comment-replay]");
    await render({ draft: null, placed, replayHref });
    expect(link()?.getAttribute("href")).toBe(replayHref + "?odlomak=" + S + "&nit=t2");
    await render({ draft: null, placed, replayHref: undefined });
    expect(link()).toBeNull();
    await render({ draft: null, placed: [{ thread: note, range: null, pending: false }], replayHref });
    expect(link()).toBeNull();
  });

  it("offers the earlier submitted version only when unplaced, not when placed or still pending", async () => {
    await render({ draft: null, placed: [{ thread, range: null, pending: false }] });
    expect(earlier()).not.toBeNull();
    await render({ draft: null, placed: [{ thread, range: { nodeId: "n1" as never, start: 0, end: 3 }, pending: false }] });
    expect(earlier()).toBeNull();
    await render({ draft: null, placed: [{ thread, range: null, pending: true }] });
    expect(earlier()).toBeNull();
  });
});

describe("the comment button without a marked passage", () => {
  const open = () => act(async () => host!.querySelector<HTMLButtonElement>("[data-new-comment]")!.click());
  const chooseParagraph = () => act(async () => {
    const select = form().querySelector("select")!;
    select.value = S;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });

  it("keeps an unpublished draft until the teacher returns and confirms a whole-work comment", async () => {
    calls.revision.mockResolvedValue("ok");
    await render({ draft: null });
    await open();
    expect(document.activeElement).toBe(field(t.wholeLabel));
    await type(t.wholeLabel, "Pojasnite uvod.");
    await act(async () => form().querySelector<HTMLButtonElement>(`[aria-label="${t.close}"]`)!.click());
    expect(host!.querySelector("dialog")).toBeNull();
    expect(calls.revision).not.toHaveBeenCalled();
    await act(async () => { host!.querySelector("section")!.dispatchEvent(new CustomEvent("studio-new-comment")); });
    expect(field(t.wholeLabel).value).toBe("Pojasnite uvod.");
    await send();
    expect(calls.revision).toHaveBeenCalledExactlyOnceWith("d1", "Pojasnite uvod.", null, 3, expect.any(Function), undefined, undefined, "q");
    expect(host!.querySelector("dialog")).toBeNull();
    await open();
    expect(field(t.wholeLabel).value).toBe("");
  });

  it("keeps an unbound proposal visible and never sends just the comment by accident", async () => {
    await render({ draft: null });
    await open();
    await chooseParagraph();
    await type(t.wholeLabel, "Novo pojašnjenje.");
    await type(t.suggestion.label, "Novi navod");
    await act(async () => {
      const select = form().querySelector("select")!;
      select.value = "";
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(submit().disabled).toBe(true);
    await act(async () => { form().dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(calls.revision).not.toHaveBeenCalled();
    expect(field(t.suggestion.label).value).toBe("Novi navod");
    await chooseParagraph();
    expect(field(t.suggestion.label).value).toBe("Novi navod");
    expect(submit().disabled).toBe(false);
  });

  it("can pick a paragraph and binds a verified fragment while trimming surrounding spaces", async () => {
    calls.revision.mockResolvedValue("ok");
    await render({ draft: null });
    await open();
    await type(t.wholeLabel, "Pojasnite odlomak.");
    await chooseParagraph();
    expect(form().querySelector("blockquote")?.textContent).toBe(QUOTE);
    await send();
    expect(calls.revision).toHaveBeenCalledExactlyOnceWith("d1", "Pojasnite odlomak.", {
      nodeId: S, startHint: 2, endHint: QUOTE.length + 2, prefix: "  ", quote: QUOTE, suffix: " ",
    }, 3, expect.any(Function), undefined, undefined, "q");
  });

  it.each(["must", "sugg", "praise", "q"])("preserves %s across a closed dialog and forwards the plan choice", async (kind) => {
    const omitCreated = vi.fn();
    calls.revision.mockResolvedValue("ok");
    await render({ draft: null, omitCreated });
    await open();
    await chooseKind(kind);
    await type(t.wholeLabel, "Pojasnite.");
    await act(async () => form().querySelector<HTMLButtonElement>(`[aria-label="${t.close}"]`)!.click());
    await open();
    expect(category().value).toBe(kind);
    await send();
    expect(calls.revision).toHaveBeenCalledExactlyOnceWith("d1", "Pojasnite.", null, 3,
      expect.any(Function), undefined, omitCreated, kind);
    await open();
    expect(category().value).toBe("q");
    await chooseKind(kind);
    await type(t.wholeLabel, "Za plan.");
    await act(async () => form().querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
    await send();
    expect(calls.revision).toHaveBeenLastCalledWith("d1", "Za plan.", null, 3,
      expect.any(Function), undefined, undefined, kind);
  });

  it("offers a manual retry without a category, preserving the draft and the plan omission callback", async () => {
    const omitCreated = vi.fn();
    calls.revision.mockResolvedValueOnce("invalid").mockResolvedValueOnce("ok");
    await render({ draft: null, omitCreated });
    await open();
    expect(category().value).toBe("q");
    expect(category().options[0]?.textContent).toBe(t.uncategorized);
    await type(t.wholeLabel, "Pojasnite uvod.");
    await send();
    expect(alert()).toContain(t.retryWithoutKind);
    expect(category().value).toBe("q");
    expect(calls.revision).toHaveBeenCalledExactlyOnceWith("d1", "Pojasnite uvod.", null, 3,
      expect.any(Function), undefined, omitCreated, "q");
    await chooseKind("");
    expect(alert()).toBeNull();
    expect(field(t.wholeLabel).value).toBe("Pojasnite uvod.");
    expect(calls.revision).toHaveBeenCalledOnce();
    await send();
    expect(calls.revision).toHaveBeenLastCalledWith("d1", "Pojasnite uvod.", null, 3,
      expect.any(Function), undefined, omitCreated);
    expect(host!.querySelector("dialog")).toBeNull();
  });

  it("omits both category and omission callback when including an untyped proposal in the plan", async () => {
    calls.suggestion.mockResolvedValue("ok");
    await render({ draft: null, omitCreated: vi.fn() });
    await open();
    await chooseParagraph();
    await chooseKind("");
    await type(t.suggestion.label, "Drugi navod");
    await act(async () => form().querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
    await send();
    expect(calls.suggestion).toHaveBeenCalledExactlyOnceWith("d1", t.suggestion.body,
      expect.objectContaining({ nodeId: S, quote: QUOTE }), 3, "Drugi navod", expect.any(Function));
  });

  it("keeps the original quote and blocks submission if a new draft loses the selected paragraph", async () => {
    await render({ draft: null });
    await open();
    await chooseParagraph();
    await type(t.wholeLabel, "Pojasnite.");
    await render({ draft: null, missing: true });
    expect(submit().disabled).toBe(true);
    expect(form().textContent).toContain(t.missingSelection);
    await send();
    expect(calls.revision).not.toHaveBeenCalled();
  });
});

it.each([true, false])("preserves the form and rechecks the revision without resending after conflict, proposal %s", async proposal => {
  const commentState = { documentId: "d1", revision: 3, hash: "a".repeat(64), submitted: false };
  const refreshRevision = vi.fn();
  const call = proposal ? calls.suggestion : calls.revision;
  call.mockResolvedValue("conflict");
  await render({ commentState, refreshRevision });
  await type(t.newLabel, "Pojasnite.");
  if (proposal) await type(t.suggestion.label, "Zamjena");
  await send();
  expect(call).toHaveBeenCalledOnce();
  expect(call.mock.calls[0]?.at(-1)).toEqual({ commentState });
  expect(refreshRevision).toHaveBeenCalledOnce();
  expect(alert()).toBe(proposal ? t.suggestion.errors.conflict : t.changedRevision);
  await render({ revision: null });
  expect(field(t.newLabel).value).toBe("Pojasnite.");
  if (proposal) expect(field(t.suggestion.label).value).toBe("Zamjena");
  expect(call).toHaveBeenCalledOnce();
});

describe("work-scoped comment drafts", () => {
  const commentState = { documentId: "d1", revision: 3, hash: "a".repeat(64), submitted: false };
  const leave = () => act(async () => { root!.render(null); });
  const open = () => act(async () => host!.querySelector<HTMLButtonElement>("[data-new-comment]")!.click());

  it("does not adopt a revision received after the first keystroke", async () => {
    const forms = commentDrafts("d1");
    await render({ forms, revision: null });
    await type(t.newLabel, "Pojasnite.");
    await render({ forms, commentState });
    expect(submit().disabled).toBe(true);
    expect(form().textContent).toContain(t.confirmVersion(3));
  });

  it("keeps the proposal through pending and requires confirmation before using a new revision", async () => {
    const forms = commentDrafts("d1");
    await render({ forms, commentState });
    await type(t.newLabel, "Pojasnite.");
    await type(t.suggestion.label, "Zamjena");
    await chooseKind("must");
    await leave();
    await render({ forms, revision: null });
    expect(submit().disabled).toBe(true);
    const changed = { ...commentState, revision: 4, submitted: true };
    await render({ forms, revision: 4, commentState: changed });
    expect(field(t.newLabel).value).toBe("Pojasnite.");
    expect(field(t.suggestion.label).value).toBe("Zamjena");
    expect(category().value).toBe("must");
    expect(submit().disabled).toBe(true);
    await act(async () => { form().dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    const confirm = [...form().querySelectorAll("button")].find(button => button.textContent === t.confirmVersion(4))!;
    await act(async () => confirm.click());
    expect(calls.suggestion).not.toHaveBeenCalled();
    calls.suggestion.mockResolvedValue("ok");
    await send();
    expect(calls.suggestion).toHaveBeenCalledExactlyOnceWith("d1", "Pojasnite.", ANCHOR, 4, "Zamjena",
      expect.any(Function), { commentState: changed }, undefined, "must");
    await leave();
    await render({ forms, revision: 4, commentState: changed });
    expect(field(t.newLabel).value).toBe("");
  });

  const card = (forms: CommentDrafts, id: string, state: "open" | "resolved" = "open") =>
    render({ forms, draft: null, placed: [{ pending: false, range: null, thread: {
      id, number: 1, state, revision: 3, anchor: null,
      comments: [{ id: "c1", role: "teacher", isOwn: true, body: "Izvor", createdWindow: "2026-11-20T10:05:00.000Z", deletedWindow: null }],
    } as CommentThread }] });
  const click = (text: string) => act(async () => {
    [...host!.querySelectorAll("button")].find(button => button.textContent?.trim() === text)!.click();
  });

  it("retains replies through resolve, reopen and replacement by a different thread with the same number", async () => {
    const forms = commentDrafts("d1");
    calls.change.mockResolvedValue("ok");
    await card(forms, "t1");
    await click(t.reply);
    await type(t.replyLabel, "Još pišem.");
    await click(t.cancel);
    await click(t.resolve);
    await card(forms, "t1", "resolved");
    await click(t.filters.resolved + "1");
    await click(t.reopen);
    expect(calls.change).toHaveBeenCalledTimes(2);
    await leave();
    await card(forms, "t2");
    expect(field(t.replyLabel).value).toBe("");
    await card(forms, "t1");
    expect(field(t.replyLabel).value).toBe("Još pišem.");
    expect(calls.reply).not.toHaveBeenCalled();
  });

  it("locks a sending reply across remounts and clears it only on a confirmed reply", async () => {
    const forms = commentDrafts("d1");
    let finish!: (value: ReplyOutcome) => void;
    calls.reply.mockReturnValueOnce(new Promise(resolve => { finish = resolve; })).mockResolvedValueOnce("ok");
    await card(forms, "t1");
    await click(t.reply);
    await type(t.replyLabel, "Još pišem.");
    await send();
    await leave();
    await card(forms, "t1");
    expect(submit().disabled).toBe(true);
    await act(async () => { form().dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
    expect(calls.reply).toHaveBeenCalledOnce();
    await act(async () => finish("unavailable"));
    expect(field(t.replyLabel).value).toBe("Još pišem.");
    await send();
    expect(calls.reply).toHaveBeenCalledTimes(2);
    expect(field(t.replyLabel).value).toBe("");
  });

  it("keeps the whole-work dialog open across layout changes until dismissed or sent", async () => {
    const forms = commentDrafts("d1");
    const mount = () => render({ forms, draft: null });
    await mount();
    await open();
    await type(t.wholeLabel, "Pojasnite uvod.");
    await leave();
    await mount();
    expect(field(t.wholeLabel).value).toBe("Pojasnite uvod.");
    await act(async () => form().querySelector<HTMLButtonElement>(`[aria-label="${t.close}"]`)!.click());
    await leave();
    await mount();
    expect(host!.querySelector("dialog")).toBeNull();
    expect(calls.revision).not.toHaveBeenCalled();
    await open();
    expect(field(t.wholeLabel).value).toBe("Pojasnite uvod.");
    calls.revision.mockResolvedValue("ok");
    await send();
    await leave();
    await mount();
    expect(host!.querySelector("dialog")).toBeNull();
    expect(calls.revision).toHaveBeenCalledOnce();
    await open();
    expect(field(t.wholeLabel).value).toBe("");
  });

  it("keeps a picked paragraph separate from a selection and refuses another document or new session", async () => {
    const forms = commentDrafts("d1");
    await render({ forms, draft: null });
    await open();
    await type(t.wholeLabel, "Za cijeli rad.");
    await act(async () => {
      const field = form().querySelector("select")!;
      field.value = S;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await type(t.suggestion.label, "Novi tekst");
    await leave();
    await render({ forms });
    expect(field(t.newLabel).value).toBe("");
    await type(t.newLabel, "Za izbor.");
    await render({ forms, documentId: "d2" });
    expect(field(t.newLabel).value).toBe("");
    await render({ forms: commentDrafts("d1") });
    expect(field(t.newLabel).value).toBe("");
    await render({ forms, draft: null });
    await open();
    expect(field(t.wholeLabel).value).toBe("Za cijeli rad.");
    expect(field(t.suggestion.label).value).toBe("Novi tekst");
    expect(form().querySelector("select")!.value).toBe(S);
    expect(calls.suggestion).not.toHaveBeenCalled();
  });

  it("locks a remounted form until its original request resolves, preserving the rejected body", async () => {
    const forms = commentDrafts("d1");
    let finish!: (value: SuggestionCommentOutcome) => void;
    calls.revision.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    await render({ forms });
    await type(t.newLabel, "Prva skica.");
    await send();
    await leave();
    await render({ forms });
    expect(submit().disabled).toBe(true);
    await send();
    await act(async () => finish("unavailable"));
    expect(calls.revision).toHaveBeenCalledOnce();
    expect(field(t.newLabel).value).toBe("Prva skica.");
    expect(submit().disabled).toBe(false);
  });
});
