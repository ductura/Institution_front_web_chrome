import { expect, it, vi } from "vitest";
import { conversationReview } from "./conversation-review";

const approved = { version: 3, kind: "approved", card: "Opis", notice: "Obavijest" };
const paused = { version: 3, kind: "paused", notice: "Stanka" };
const withdrawn = { version: 3, kind: "withdrawn", notice: "Povučeno" };

it("starts closed without the exact reviewed projection for this version", () => {
  for (const decision of [null, undefined, {}, { ...approved, version: 2 }, { ...approved, version: "3" },
    { ...approved, card: " " }, { ...approved, notice: 1 }, { ...approved, actor: "osoba" },
    { ...paused, card: "staro" }, { ...paused, kind: "report" }, Object.create(approved)]) {
    const view = conversationReview(3, decision);
    expect(view.snapshot()).toBe("hidden");
    expect(view.signal.aborted).toBe(true);
    view.update(approved);
    expect(view.snapshot()).toBe("hidden");
  }
  for (const version of [0, -1, 0.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])
    expect(conversationReview(version, { ...approved, version }).snapshot()).toBe("hidden");
});

it("invalidates the read before notifying and never resumes that version", () => {
  const view = conversationReview(3, approved);
  const listener = vi.fn(() => [view.snapshot(), view.signal.aborted]);
  const unsubscribe = view.subscribe(listener);
  expect(view.signal.aborted).toBe(false);
  view.update({ ...approved });
  expect(listener).not.toHaveBeenCalled();
  view.update(paused);
  view.update(paused);
  view.update(approved);
  expect(listener).toHaveBeenCalledOnce();
  expect(listener).toHaveReturnedWith(["paused", true]);
  expect(view.snapshot()).toBe("paused");
  view.update(withdrawn);
  view.update(paused);
  expect(view.snapshot()).toBe("withdrawn");
  unsubscribe();
  view.update(null);
  expect(view.snapshot()).toBe("hidden");
  expect(listener).toHaveBeenCalledTimes(2);
});

it("requires a fresh binding to a separately approved version", () => {
  const newer = { ...approved, version: 4 };
  for (const initial of [approved, paused, withdrawn]) {
    const view = conversationReview(3, initial);
    view.update(newer);
    expect(view.snapshot()).toBe("hidden");
    expect(view.signal.aborted).toBe(true);
    view.update(approved);
    expect(view.snapshot()).toBe("hidden");
  }
  expect(conversationReview(4, newer).snapshot()).toBe("approved");
});
