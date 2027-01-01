// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CommentThread, ListOutcome } from "@/client/comments";
import { useComments } from "@/components/teacher/TeacherComments";
import { REVIEW_REFRESH_MS } from "@/components/review-updates";
import { messagesHr } from "@/lib/i18n/messages.hr";
import { teacherCommentsMessages as t } from "./messages.hr";
import TeacherCommentsPanel from "./TeacherCommentsPanel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const list = vi.hoisted(() => vi.fn<() => Promise<ListOutcome>>());
vi.mock("@/client/comments", async (original) => ({ ...(await original<typeof import("@/client/comments")>()), listComments: list }));

let host: HTMLElement;
let root: Root;
let allowed = true;
const current = () => allowed;
const entry = { id: "c1", role: "teacher", body: "Zašto?", isOwn: true, createdWindow: "2026-11-20T10:00:00Z", deletedWindow: null } as const;
const thread: CommentThread = { id: "t1", number: 1, revision: 1, state: "open", anchor: null, comments: [entry] };
let refresh: () => void;

function OpenWork({ id, active }: { id: string; active: boolean }) {
  const { outcome, load } = useComments(id, current, active);
  refresh = load;
  const placed = outcome?.kind === "ok" ? outcome.threads.map((item) => ({ thread: item, range: null, pending: false })) : [];
  return h(TeacherCommentsPanel, { documentId: id, outcome, placed, nodeOrder: [], draft: null, revision: 1,
    current, onReload: load, onShow: vi.fn(), onDraftDone: vi.fn() });
}

const render = (id = "d1", active = true) => act(async () => { root.render(h(OpenWork, { id, active })); });
const tick = (count = 1) => act(async () => { await vi.advanceTimersByTimeAsync(count * REVIEW_REFRESH_MS); });
const visibility = (hidden: boolean) => act(async () => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  document.dispatchEvent(new Event("visibilitychange"));
});

beforeEach(() => {
  vi.useFakeTimers();
  list.mockReset().mockResolvedValue({ kind: "ok", threads: [thread] });
  allowed = true;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("receives an answer beside a typed reply and preserves that draft on an unavailable read", async () => {
  await render();
  await act(async () => host.querySelector<HTMLButtonElement>("article button[aria-expanded]")!.click());
  const draft = host.querySelector("textarea")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(draft, "Nedovršeni odgovor");
    draft.dispatchEvent(new Event("input", { bubbles: true }));
  });
  list.mockResolvedValueOnce({ kind: "unavailable" }).mockResolvedValue({ kind: "ok", threads: [
    { ...thread, state: "answered", comments: [entry, { ...entry, id: "c2", role: "student", body: "Odgovor studenta", isOwn: false }] },
  ] });
  await tick();
  expect(host.textContent).toContain(t.stale);
  await tick();
  expect(list).toHaveBeenCalledTimes(2);
  await tick();
  expect(host.textContent).not.toContain(t.stale);
  expect(host.textContent).toContain("Odgovor studenta");
  expect(host.querySelector("textarea")).toBe(draft);
  expect(draft.value).toBe("Nedovršeni odgovor");
});

it("resumes on visibility and online, then stops and drops private data on denial", async () => {
  await render();
  // ED-POB-07: the card's name says who wrote the comment.
  expect(host.querySelector("article")!.getAttribute("aria-label")).toContain(", Vi, ");
  await visibility(true);
  await tick(3);
  expect(list).toHaveBeenCalledTimes(1);
  await visibility(false);
  expect(list).toHaveBeenCalledTimes(2);
  list.mockResolvedValueOnce({ kind: "forbidden" });
  await act(async () => { window.dispatchEvent(new Event("online")); });
  await tick(4);
  expect(host.textContent).not.toContain(entry.body);
  expect(list).toHaveBeenCalledTimes(3);
});

it("coalesces reads after a write and discards a late result for another work", async () => {
  let done!: (value: ListOutcome) => void;
  list.mockImplementationOnce(() => new Promise((resolve) => { done = resolve; }));
  await render();
  await tick(5);
  refresh(); refresh();
  expect(list).toHaveBeenCalledTimes(1);
  await act(async () => { done({ kind: "ok", threads: [] }); });
  expect(list).toHaveBeenCalledTimes(2);
  expect(host.textContent).toContain(entry.body);
  list.mockImplementationOnce(() => new Promise((resolve) => { done = resolve; }));
  await tick();
  list.mockResolvedValue({ kind: "ok", threads: [] });
  await render("d2");
  await act(async () => { done({ kind: "ok", threads: [thread] }); });
  expect(host.textContent).not.toContain(entry.body);
  await render("d2", false);
  await tick(3);
  expect(list).toHaveBeenCalledTimes(4);
});

it("keeps secondary actions folded, restores focus on Escape and leaves retry visible on failure", async () => {
  await render();
  const tools = host.querySelector<HTMLElement>("[data-comment-tools]")!;
  const toggle = tools.querySelector<HTMLButtonElement>("button[aria-controls]")!;
  const body = document.getElementById(toggle.getAttribute("aria-controls")!)!;
  const refreshButton = () => [...tools.querySelectorAll("button")].find(b => b.textContent === messagesHr.comments.refresh)!;
  expect(toggle.textContent).toBe(t.tools);
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(body.hidden).toBe(true);
  expect(body.contains(refreshButton())).toBe(true);
  expect(body.textContent).toContain(t.note);
  expect(body.textContent).toContain(t.hint);
  expect(host.querySelector("[data-new-comment]")!.closest("[hidden]")).toBeNull();
  await act(async () => toggle.click());
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(body.hidden).toBe(false);
  await act(async () => {
    refreshButton().focus();
    refreshButton().dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect(body.hidden).toBe(true);
  expect(document.activeElement).toBe(toggle);
  list.mockResolvedValueOnce({ kind: "unavailable" });
  await tick();
  expect(host.textContent).toContain(t.stale);
  expect(refreshButton().closest("[hidden]")).toBeNull();
  await act(async () => refreshButton().click());
  expect(host.textContent).not.toContain(t.stale);
  expect(body.contains(refreshButton())).toBe(true);
});

it("offers the consultation print only after a successful read", async () => {
  await render();
  expect(host.textContent).toContain("Ispis za konzultacije");
  list.mockResolvedValue({ kind: "forbidden" });
  await act(async () => { refresh(); });
  await tick(2);
  expect(host.textContent).not.toContain("Ispis za konzultacije");
  expect(host.textContent).not.toContain(entry.body);
});

it("checks the session again after a pending read returns", async () => {
  let done!: (value: ListOutcome) => void;
  list.mockImplementationOnce(() => new Promise((resolve) => { done = resolve; }));
  await render();
  allowed = false;
  await act(async () => { done({ kind: "ok", threads: [thread] }); });
  await tick(3);
  expect(host.textContent).not.toContain(entry.body);
  expect(list).toHaveBeenCalledTimes(1);
});
