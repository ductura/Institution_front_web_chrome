// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { forbiddenInReview, NEVER } from "../../forbidden";
import { FinalReview, ReviewButton, StudentViewButton, type FinalReviewProps, type Stage } from "./FinalReview";
import { osvrtMessages } from "./messages.hr";
import { canPublish, differs, isDone, publicPreview, type OsvrtNote, type Packet, type Published } from "./model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.removeAttribute("open"); };

const note = (o: Partial<OsvrtNote> & { id: string }): OsvrtNote => ({
  block: "b1", blockName: "Uvod", quote: "citat", type: "feedback", text: "tekst", ...o,
});

describe("model", () => {
  const notes = [
    note({ id: "1", type: "personal", text: "tajna" }),
    note({ id: "2", type: "question", text: " pitanje " }),
    note({ id: "3", type: "feedback", text: "  " }),
    note({ id: "4", type: "feedback", quote: "", text: "bez citata" }),
  ];
  it("never puts private or empty notes in the packet", () => {
    const p = publicPreview(notes, "  poruka ", 2);
    expect(p.body).toBe("poruka");
    expect(p.items.map((i) => i.text)).toEqual(["pitanje"]);
    expect(JSON.stringify(p)).not.toContain("tajna");
  });
  it("needs a message or a shareable note", () => {
    expect(canPublish(publicPreview([], " ", 1))).toBe(false);
    expect(canPublish(publicPreview([], "x", 1))).toBe(true);
  });
  it("tracks whether the confirmed packet still matches the draft", () => {
    const a = publicPreview([], "x", 1);
    const pub: Published = { ...a, at: "2026-12-13T10:00:00Z" };
    expect(differs(null, a)).toBe(true);
    expect(isDone(pub, a)).toBe(true);
    expect(isDone(pub, publicPreview([], "y", 1))).toBe(false);
  });
});

describe("messages", () => {
  it("pass the forbidden-term scans and keep grade separate", () => {
    const all: string[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === "string") all.push(v);
      else if (typeof v === "function") all.push(String((v as (a: unknown, b: unknown) => unknown)("Ana", 1)));
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    Object.values(osvrtMessages).forEach(walk);
    for (const s of all) {
      expect(s).not.toMatch(NEVER);
      expect(forbiddenInReview(s)).toEqual([]);
      expect(s).not.toMatch(/izmišljeno|·/i);
    }
    expect(osvrtMessages.gradeLine).toMatch(/Merlin/);
  });
});

describe("FinalReview", () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
  afterEach(() => { act(() => root.unmount()); host.remove(); });

  const base = (o: Partial<FinalReviewProps> = {}): FinalReviewProps => ({
    stage: "review", onStage: () => undefined, student: "Ana", teacher: "Prof", title: "Rad", version: 2,
    readCount: 3, chapterCount: 7, notes: [note({ id: "1", type: "personal", text: "tajna" }), note({ id: "2", type: "question", text: "Zašto?" })],
    draft: "", onDraftChange: () => undefined, published: null, ...o,
  });
  const render = (p: FinalReviewProps) => act(() => root.render(h(FinalReview, p)));
  const text = () => document.body.textContent ?? "";
  const btn = (label: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(label));

  it("renders nothing when closed", () => {
    render(base({ stage: "closed" }));
    expect(text()).toBe("");
  });

  it("review stage shows progress, the shared notes and the grade line, not private text", () => {
    render(base());
    expect(text()).toContain("Pročitana poglavlja: 3 od 7");
    expect(text()).toContain("Zašto?");
    expect(text()).not.toContain("tajna");
    expect(text()).toContain("Merlin");
    expect(text()).toContain("(1)");
  });

  it("typing and moving on go through props", () => {
    const onDraftChange = vi.fn();
    const stages: Stage[] = [];
    render(base({ onDraftChange, onStage: (s) => stages.push(s) }));
    const ta = document.querySelector("textarea")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(ta, "Bravo");
      ta.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(onDraftChange).toHaveBeenCalledWith("Bravo");
    act(() => btn("Pregledaj kao student")!.click());
    expect(stages).toEqual(["check"]);
  });

  it("check stage disables confirming an empty review and without a publish route", () => {
    render(base({ stage: "check", notes: [], onPublish: async () => ({ kind: "error" }) }));
    expect(btn("Zaključi pregled")!.hasAttribute("disabled") || btn("Zaključi pregled")!.getAttribute("aria-disabled") === "true").toBe(true);
    expect(text()).toContain(osvrtMessages.emptyDraft);
    render(base({ stage: "check", draft: "x" }));
    expect(text()).toContain(osvrtMessages.publishMissing);
  });

  it("confirming publishes only the public packet and moves to the done dialog", async () => {
    const stages: Stage[] = [];
    const onPublished = vi.fn();
    const onPublish = vi.fn(async (p: Packet) => ({ kind: "ok" as const, published: { ...p, at: "t" } }));
    render(base({ stage: "check", draft: "Poruka", onPublish, onPublished, onStage: (s) => stages.push(s) }));
    await act(async () => { btn("Zaključi pregled")!.click(); });
    expect(onPublish).toHaveBeenCalledTimes(1);
    const sent = onPublish.mock.calls[0]![0];
    expect(JSON.stringify(sent)).not.toContain("tajna");
    expect(sent.body).toBe("Poruka");
    expect(onPublished).toHaveBeenCalled();
    expect(stages).toEqual(["done"]);
  });

  it("two clicks in the same tick publish once", async () => {
    let release: () => void = () => undefined;
    const onPublish = vi.fn((p: Packet) => new Promise<{ kind: "ok"; published: Published }>((r) => { release = () => r({ kind: "ok", published: { ...p, at: "t" } }); }));
    render(base({ stage: "check", draft: "P", onPublish }));
    const b = btn("Zaključi pregled")!;
    await act(async () => { b.click(); b.click(); });
    expect(onPublish).toHaveBeenCalledTimes(1);
    await act(async () => { release(); });
  });

  it("the trigger buttons switch their label when the review is done", () => {
    act(() => root.render(h(ReviewButton, { done: false, onClick: () => undefined })));
    expect(text()).toContain("Završni osvrt");
    act(() => root.render(h(ReviewButton, { done: true, onClick: () => undefined })));
    expect(text()).toContain("Pregled završen");
    act(() => root.render(h(StudentViewButton, { onClick: () => undefined })));
    expect(text()).toContain("Prikaz studenta");
  });

  it("a conflict opens the conflict dialog, a failure keeps the draft and shows an error", async () => {
    const stages: Stage[] = [];
    render(base({ stage: "check", draft: "P", onPublish: async () => ({ kind: "conflict" }), onStage: (s) => stages.push(s) }));
    await act(async () => { btn("Zaključi pregled")!.click(); });
    expect(stages).toEqual(["conflict"]);
    render(base({ stage: "check", draft: "P", onPublish: async () => ({ kind: "error" }) }));
    await act(async () => { btn("Zaključi pregled")!.click(); });
    expect(text()).toContain(osvrtMessages.failed);
  });

  it("an unchanged confirmed review offers Gotovo; a changed one offers Ažuriraj", () => {
    const pub: Published = { ...publicPreview([], "P", 2), at: "t" };
    render(base({ stage: "check", notes: [], draft: "P", published: pub, onPublish: async () => ({ kind: "error" }) }));
    expect(btn("Gotovo")).toBeTruthy();
    render(base({ stage: "check", notes: [], draft: "P2", published: pub, onPublish: async () => ({ kind: "error" }) }));
    expect(btn("Ažuriraj osvrt")).toBeTruthy();
  });

  it("student view shows the confirmed packet, not the draft, and the empty state", () => {
    const pub: Published = { ...publicPreview([], "Potvrđeno", 2), at: "t" };
    render(base({ stage: "preview", draft: "Neko drugo", published: pub, onDownload: () => undefined, studentCopy: h("p", null, "Rad") }));
    expect(text()).toContain("Potvrđeno");
    expect(text()).not.toContain("Neko drugo");
    expect(btn("Preuzmi osvrt")).toBeTruthy();
    expect(btn("Pročitaj kao student")).toBeTruthy();
    render(base({ stage: "preview" }));
    expect(text()).toContain(osvrtMessages.emptyConfirmed);
  });

  it("done, student copy and conflict dialogs render", () => {
    render(base({ stage: "done" }));
    expect(text()).toContain("Pregled zaključen");
    render(base({ stage: "student", studentCopy: h("p", null, "Sadržaj rada") }));
    expect(text()).toContain("Sadržaj rada");
    render(base({ stage: "conflict" }));
    expect(text()).toContain(osvrtMessages.conflictBody);
  });
});
