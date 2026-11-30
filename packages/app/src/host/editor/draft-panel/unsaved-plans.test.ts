// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";

import { CURRENT_KEY, endSessions, type MarkStore } from "@/client/session-marks";
import { forgetTabData } from "@/client/tab-data";

import { EMPTY_PLAN } from "./draft-model";
import { dropUnsavedMemory, setMarkStoreForTests, unsavedPlans } from "./unsaved-plans";
import { openWriteSession } from "./write-session";

const KEY = "ductura.draft-plan-unsaved";
const kept = { plan: { ...EMPTY_PLAN, question: "Izmišljeno neposlano pitanje" }, base: EMPTY_PLAN };

function marks(): MarkStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}
const signIn = (store: MarkStore, tag: string, at: number) => store.setItem(CURRENT_KEY, JSON.stringify({ tag, at }));
/** A new page load in the same tab: memory is gone, sessionStorage stays. */
const reload = () => dropUnsavedMemory();

afterEach(() => {
  setMarkStoreForTests(null);
  dropUnsavedMemory();
  window.sessionStorage.clear();
});

describe("unsaved plans belong to the session they were written under (F4-PM2-R15, D-118)", () => {
  it("are read back by the same session after a reload", () => {
    const store = marks();
    setMarkStoreForTests(() => store);
    signIn(store, "tag-a", 1);
    unsavedPlans.set("doc-1", kept);
    reload();
    expect(unsavedPlans.get("doc-1")?.plan.question).toBe("Izmišljeno neposlano pitanje");
  });

  it("are never shown to the next session in the tab and are removed from storage", () => {
    const store = marks();
    setMarkStoreForTests(() => store);
    signIn(store, "tag-a", 1);
    unsavedPlans.set("doc-1", kept);
    // The panel was closed, so nothing mounted heard the sign-out; another person signs in here.
    endSessions(store, ["tag-a"]);
    signIn(store, "tag-b", 2);
    reload();
    expect(unsavedPlans.has("doc-1")).toBe(false);
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });

  it("are dropped from memory too when the session changes without a reload", () => {
    const store = marks();
    setMarkStoreForTests(() => store);
    signIn(store, "tag-a", 1);
    unsavedPlans.set("doc-1", kept);
    endSessions(store, ["tag-a"]);
    expect(unsavedPlans.get("doc-1")).toBeUndefined();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
  });

  it("are not read once their session has ended, even with no newer one recorded", () => {
    const store = marks();
    setMarkStoreForTests(() => store);
    signIn(store, "tag-a", 1);
    unsavedPlans.set("doc-1", kept);
    endSessions(store, ["tag-a"]);
    reload();
    expect(unsavedPlans.has("doc-1")).toBe(false);
  });

  it("an older copy without an owner is not read", () => {
    const store = marks();
    setMarkStoreForTests(() => store);
    signIn(store, "tag-a", 1);
    window.sessionStorage.setItem(KEY, JSON.stringify({ "doc-1": kept }));
    expect(unsavedPlans.has("doc-1")).toBe(false);
  });

  it("are removed by the sign-out step itself, whatever the session record says", () => {
    unsavedPlans.set("doc-1", kept);
    expect(window.sessionStorage.getItem(KEY)).toContain("Izmišljeno neposlano pitanje");
    forgetTabData();
    reload();
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
    expect(unsavedPlans.has("doc-1")).toBe(false);
  });

  it("a write of an ended session keeps nothing under the next one (codex DraftPanelHost.tsx:125)", () => {
    const store = marks();
    setMarkStoreForTests(() => store);
    signIn(store, "tag-a", 1);
    const owner = { tag: "tag-a", at: 1 };
    endSessions(store, ["tag-a"]);
    signIn(store, "tag-b", 2);
    unsavedPlans.set("doc-1", kept, owner);
    expect(unsavedPlans.has("doc-1")).toBe(false);
    expect(window.sessionStorage.getItem(KEY)).toBeNull();
    // The live session's own write is kept, and an ended session's delete leaves it.
    unsavedPlans.set("doc-1", kept, { tag: "tag-b", at: 2 });
    unsavedPlans.delete("doc-1", owner);
    expect(unsavedPlans.has("doc-1")).toBe(true);
  });

  it("a write started without a session stops once someone signs in (heard in storage)", () => {
    const store = marks();
    setMarkStoreForTests(() => store);
    const session = openWriteSession(null, undefined, { store, target: window, openChannel: null });
    expect(session.alive()).toBe(true);
    signIn(store, "tag-b", 2);
    window.dispatchEvent(new StorageEvent("storage", { key: CURRENT_KEY }));
    expect(session.signal.aborted).toBe(true);
    expect(session.alive()).toBe(false);
    session.close();
  });

  it("a write stops when its panel's own stop aborts", () => {
    const store = marks();
    setMarkStoreForTests(() => store);
    signIn(store, "tag-a", 1);
    const stop = new AbortController();
    const session = openWriteSession({ tag: "tag-a", at: 1 }, stop.signal, { store, target: null, openChannel: null });
    expect(session.alive()).toBe(true);
    stop.abort();
    expect(session.alive()).toBe(false);
    session.close();
  });
});
