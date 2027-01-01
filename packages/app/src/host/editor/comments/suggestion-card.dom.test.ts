// @vitest-environment jsdom
// ED-D-PRIJEDLOG: the teacher's proposed text on a comment card (prototype app.js `.sugg`). Invented comments only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CommentsPanel } from "./CommentsPanel";
import { editorSuggestionsHr } from "../../../../../../src/components/editor/suggestions/index.ts";
import { commentsHr as t } from "./messages.hr";
import { commentOf } from "./port";
import type { Comment, CommentsPort, Role } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const S = "cccccccc-0000-4000-8000-000000000001";
const base: Comment = {
  id: "t1", role: "teacher", kind: "sugg", text: "Prijedlog izmjene.", place: { from: 1, to: 6, quote: "prvo", lost: false },
  also: [], resolved: false, confirmed: null, round: 1, ts: 1, replies: [], template: null,
  suggestion: { id: S, text: "drugo", state: "pending" },
};
const portOf = (comments: readonly Comment[]): CommentsPort & { reads: number } => {
  const port = {
    reads: 0,
    read: async () => { port.reads += 1; return { kind: "ready" as const, comments, round: 1, templates: [] }; },
    create: async () => ({ kind: "rejected" as const }), reply: async () => ({ kind: "rejected" as const }),
    setResolved: async () => ({ kind: "rejected" as const }), confirm: async () => ({ kind: "rejected" as const }),
    sendBack: async () => ({ kind: "rejected" as const }), addPlace: async () => ({ kind: "rejected" as const }),
    saveTemplate: async () => ({ kind: "rejected" as const }), deleteTemplate: async () => ({ kind: "rejected" as const }),
  };
  return port;
};

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; host?.remove(); host = null; });

async function mount(comment: Comment, opts: { role?: Role; submitted?: boolean; onSuggestion?: (c: Comment, d: "accept" | "reject", reason?: string) => Promise<string>; onLinked?: (ids: ReadonlySet<string>) => void; rejectReasonOf?: (id: string) => string | undefined; offersReason?: boolean } = {}) {
  const port = portOf([comment]);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(h(CommentsPanel, { workId: "d", role: opts.role ?? "student", submitted: opts.submitted ?? false, port,
      selection: () => null, docSize: () => 100, onJump: () => {}, onSuggestion: opts.onSuggestion, onLinked: opts.onLinked, rejectReasonOf: opts.rejectReasonOf, offersReason: opts.offersReason }));
  });
  return port;
}
const button = (name: string) => [...host!.querySelectorAll("button")].find((b) => b.textContent === name);

describe("commentOf carries the suggestion", () => {
  const thread = (anchor: unknown) => ({
    id: "t1", anchor, state: "open", kind: "sugg", revision: 2, round: 1, mandatory: false, confirmed: false, also: [],
    suggestion: { id: S, text: "drugo", state: "pending" },
    comments: [{ id: "c1", role: "teacher", isOwn: false, body: "Prijedlog izmjene.", createdWindow: "2026-11-20T10:05:00.000Z", deletedWindow: null }],
  }) as unknown as Parameters<typeof commentOf>[0];
  it("on a place, never on a comment on the whole work", () => {
    const a = { nodeId: "0f8e2a64-1b3c-4d5e-8f60-718293a4b5c6", quote: "prvo", prefix: "", suffix: "", startHint: 1, endHint: 6 };
    expect(commentOf(thread(a), {}).suggestion).toEqual({ id: S, text: "drugo", state: "pending" });
    expect(commentOf(thread(null), {}).suggestion).toBeNull();
  });
});

describe("suggestion on a comment card", () => {
  it("shows the marked text struck out and the proposal, with Prihvati and Odbij for the student", async () => {
    const linked: ReadonlySet<string>[] = [];
    await mount(base, { onSuggestion: async () => "", onLinked: (ids) => linked.push(ids) });
    const box = host!.querySelector("[data-suggestion]")!;
    // Uredjivac-paneli: the student reads the change on the paper snippet of the card.
    expect(host!.querySelector("[data-card-quote] del")?.textContent).toBe("prvo");
    expect(host!.querySelector("[data-card-quote] ins")?.textContent).toBe("drugo");
    expect(button(t.suggestion.accept)).toBeDefined();
    expect(button(t.suggestion.reject)).toBeDefined();
    expect([...linked.at(-1)!]).toEqual([S]);
  });

  it("asks the host, shows its answer and reads the list again", async () => {
    const decide = vi.fn(async () => "Prijedlog je unesen u tekst.");
    const port = await mount(base, { onSuggestion: decide });
    const before = port.reads;
    await act(async () => { button(t.suggestion.accept)!.click(); });
    expect(decide).toHaveBeenCalledWith(expect.objectContaining({ id: "t1" }), "accept");
    expect(host!.textContent).toContain("Prijedlog je unesen u tekst.");
    expect(port.reads).toBe(before + 1);
  });

  it("E27: passes the typed reason with Odbij, and names the reason of a rejected one", async () => {
    const decide = vi.fn(async () => "Prijedlog je odbijen.");
    await mount(base, { onSuggestion: decide, offersReason: true });
    await act(async () => { button(editorSuggestionsHr.reason.add)!.click(); });
    const input = host!.querySelector<HTMLInputElement>("[data-suggestion] input")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, " iz izvora ");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { button(t.suggestion.reject)!.click(); });
    expect(decide).toHaveBeenCalledWith(expect.objectContaining({ id: "t1" }), "reject", "iz izvora");
    act(() => root?.unmount()); host?.remove();
    await mount({ ...base, suggestion: { id: S, text: "drugo", state: "rejected" } }, { rejectReasonOf: (id) => (id === S ? "iz izvora" : undefined) });
    expect(host!.querySelector("[data-reject-reason]")?.textContent).toBe(editorSuggestionsHr.reason.given.replace("{reason}", "iz izvora"));
  });

  it("offers no decision to the teacher, after submission or without a host", async () => {
    for (const opts of [{ role: "teacher" as const }, { submitted: true }]) {
      await mount(base, { ...opts, onSuggestion: async () => "" });
      expect(button(t.suggestion.accept)).toBeUndefined();
      expect(button(t.suggestion.reject)).toBeUndefined();
      act(() => root?.unmount()); host?.remove();
    }
    await mount(base);
    expect(button(t.suggestion.accept)).toBeUndefined();
    expect(button(t.suggestion.reject)).toBeUndefined();
  });

  it("offers no decision on a comment on the whole work or on a decided suggestion", async () => {
    await mount({ ...base, general: true }, { onSuggestion: async () => "" });
    expect(button(t.suggestion.accept)).toBeUndefined();
    expect(button(t.suggestion.reject)).toBeUndefined();
    act(() => root?.unmount()); host?.remove();
    for (const state of ["accepted", "rejected"] as const) {
      await mount({ ...base, suggestion: { id: S, text: "drugo", state } }, { onSuggestion: async () => "" });
      expect(button(t.suggestion.accept)).toBeUndefined();
      expect(button(t.suggestion.reject)).toBeUndefined();
      act(() => root?.unmount()); host?.remove();
    }
  });

  describe("on a lost place", () => {
    const lost: Comment = { ...base, place: { ...base.place, lost: true } };

    it("offers Odbij but not Prihvati, and says the text is gone", async () => {
      await mount(lost, { onSuggestion: async () => "" });
      expect(button(t.suggestion.accept)).toBeUndefined();
      expect(button(t.suggestion.reject)).toBeDefined();
      expect(host!.textContent).toContain(t.textGone);
    });

    it("sends the rejection for that comment and reads the list again", async () => {
      const decide = vi.fn(async () => "Prijedlog je odbijen.");
      const port = await mount(lost, { onSuggestion: decide });
      const before = port.reads;
      await act(async () => { button(t.suggestion.reject)!.click(); });
      expect(decide).toHaveBeenCalledTimes(1);
      expect(decide).toHaveBeenCalledWith(expect.objectContaining({ id: "t1" }), "reject");
      expect(host!.textContent).toContain("Prijedlog je odbijen.");
      expect(port.reads).toBe(before + 1);
    });

    it("still offers nothing to the teacher, after submission or without a host", async () => {
      for (const opts of [{ role: "teacher" as const, onSuggestion: async () => "" }, { submitted: true, onSuggestion: async () => "" }, {}]) {
        await mount(lost, opts);
        expect(button(t.suggestion.reject)).toBeUndefined();
        act(() => root?.unmount()); host?.remove();
      }
    });
  });

  it("names a decided suggestion instead of the buttons", async () => {
    await mount({ ...base, suggestion: { id: S, text: "drugo", state: "rejected" } }, { onSuggestion: async () => "" });
    expect(host!.textContent).toContain(t.suggestion.rejected);
    expect(button(t.suggestion.accept)).toBeUndefined();
  });
});
