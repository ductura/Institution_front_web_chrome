// @vitest-environment jsdom
// F4-PM2-R15, codex thread on WEB#1231 (DraftPanelHost.tsx:125): the student closes the dialog while a write waits in
// the queue or for its read, then signs out in another tab. The closed panel no longer hears the sign-out, but the
// write does (write-session.ts): no PUT is sent after it, and a failure after it never puts the old plan back into
// the unsent plans of the next session. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The closed panel never hears the sign-out: only the write's own watch can stop it.
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalSignedOut: () => false }));

import { CURRENT_KEY, ENDED_KEY, SESSION_END_CHANNEL } from "@/client/session-marks";

import { DraftPanelHost } from "./DraftPanelHost";
import { EMPTY_PLAN, type DraftPlan } from "./draft-model";
import { dropUnsavedMemory, unsavedPlans } from "./unsaved-plans";
import { createWriteQueue } from "./plan-writes";
import { versionedTestApi, type PlanApi, type PlanRead, type PlanWrite } from "./plan-test-fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = "ductura.draft-plan-unsaved";
const signIn = (tag: string, at: number) => window.localStorage.setItem(CURRENT_KEY, JSON.stringify({ tag, at }));
/** What a sign-out in another tab leaves in this browser (logout-request.ts): the session ended, none is current. */
async function signOutElsewhere(tag: string): Promise<void> {
  window.localStorage.setItem(ENDED_KEY, JSON.stringify([tag]));
  window.localStorage.removeItem(CURRENT_KEY);
  await act(async () => { window.dispatchEvent(new StorageEvent("storage", { key: ENDED_KEY })); });
}

beforeEach(() => { signIn("tag-a", 1); });
afterEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  dropUnsavedMemory();
});

type Gate = { resolve: (answer?: "fail") => void };
function gatedServer(initial: DraftPlan) {
  const state = { plan: initial, reads: 0, writes: [] as DraftPlan[], readSignals: [] as (AbortSignal | undefined)[], writeSignals: [] as (AbortSignal | undefined)[] };
  const gates: Gate[] = [];
  // Every call answers only when the test lets it go, aborted or not (a server that answered anyway).
  const plans: PlanApi = {
    read: vi.fn((_d, stop) => {
      state.reads += 1;
      state.readSignals.push(stop);
      if (state.reads === 1) return Promise.resolve<PlanRead>({ kind: "ready", plan: state.plan });
      return new Promise<PlanRead>((resolve) => { gates.push({ resolve: (a) => resolve(a === "fail" ? { kind: "unavailable" } : { kind: "ready", plan: state.plan }) }); });
    }),
    write: vi.fn((_d, plan, _k, stop) => {
      state.writes.push(plan);
      state.writeSignals.push(stop);
      return new Promise<PlanWrite>((resolve) => { gates.push({ resolve: (a) => { if (a === "fail") resolve("unavailable"); else { state.plan = plan; resolve("saved"); } } }); });
    }),
  };
  const settle = () => act(async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); });
  const release = async (answer?: "fail") => { for (const g of gates.splice(0)) await act(async () => { g.resolve(answer); }); await settle(); };
  return { state, plans, release, settle };
}

async function open(plans: PlanApi): Promise<{ root: Root; el: HTMLElement; close: () => void }> {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  // Its own queue (a fresh tab): a write a test leaves pending never holds up the next test.
  const writes = createWriteQueue(() => null);
  await act(async () => { root.render(createElement(DraftPanelHost, { editor: null, documentId: "doc-1", storage: null, plans: versionedTestApi(plans), writes })); });
  // Closing the dialog unmounts the panel (StudentToolbar); a pending change is written from the unmount.
  return { root, el, close: () => { act(() => root.unmount()); el.remove(); } };
}
const question = (root: HTMLElement) => {
  const l = [...root.querySelectorAll("label")].find((x) => x.textContent === "Glavna tvrdnja rada")!;
  return document.getElementById(l.htmlFor) as HTMLInputElement;
};
const type = async (el: HTMLInputElement, value: string) => {
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
};
const leaveField = async (el: Element) => { await act(async () => { el.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); }); };

/** Nothing of tag-a's plan is kept for the person who signs in next in this tab. */
function nothingKeptForNext(): void {
  signIn("tag-b", 2);
  expect(unsavedPlans.has("doc-1")).toBe(false);
  expect(window.sessionStorage.getItem(KEY) ?? "").not.toContain("Neposlano");
}

describe("a closed panel's write does not outlive a sign-out in another tab (codex DraftPanelHost.tsx:125)", () => {
  it("closed while the write waits for its read: the read is aborted and no PUT follows", async () => {
    const { state, plans, release, settle } = gatedServer(EMPTY_PLAN);
    const m = await open(plans);
    await type(question(m.el), "Neposlano pitanje prethodne sesije");
    m.close();
    await settle();
    expect(state.reads).toBe(2);
    expect(state.readSignals[1]!.aborted).toBe(false);
    await signOutElsewhere("tag-a");
    expect(state.readSignals[1]!.aborted).toBe(true);
    await release();
    expect(state.writes).toHaveLength(0);
    nothingKeptForNext();
  });

  it("a read that fails after the sign-out does not put the old plan back under the next session", async () => {
    const { state, plans, release, settle } = gatedServer(EMPTY_PLAN);
    const m = await open(plans);
    await type(question(m.el), "Neposlano pitanje prethodne sesije");
    m.close();
    await settle();
    await signOutElsewhere("tag-a");
    // Another person signs in before the old read answers; the answer is a failure.
    signIn("tag-b", 2);
    await release("fail");
    expect(state.writes).toHaveLength(0);
    expect(unsavedPlans.has("doc-1")).toBe(false);
    expect(window.sessionStorage.getItem(KEY) ?? "").not.toContain("Neposlano");
  });

  it("closed while the write waits in the queue behind another: it never reads nor sends", async () => {
    const { state, plans, release, settle } = gatedServer(EMPTY_PLAN);
    const m = await open(plans);
    await type(question(m.el), "Prvo neposlano pitanje");
    await leaveField(question(m.el));
    await settle();
    await type(question(m.el), "Neposlano drugo pitanje");
    m.close();
    await settle();
    // The opening read and the first write's read; the second write waits for the first one.
    expect(state.reads).toBe(2);
    await signOutElsewhere("tag-a");
    await release();
    await release();
    expect(state.reads).toBe(2);
    expect(state.writes).toHaveLength(0);
    nothingKeptForNext();
  });

  it("closed while the PUT is on its way: the PUT is aborted and its failure keeps nothing", async () => {
    const { state, plans, release, settle } = gatedServer(EMPTY_PLAN);
    const m = await open(plans);
    await type(question(m.el), "Neposlano pitanje na putu");
    m.close();
    await settle();
    await release(); // the write's read
    expect(state.writes).toHaveLength(1);
    expect(state.writeSignals[0]!.aborted).toBe(false);
    await signOutElsewhere("tag-a");
    expect(state.writeSignals[0]!.aborted).toBe(true);
    signIn("tag-b", 2);
    await release("fail");
    expect(unsavedPlans.has("doc-1")).toBe(false);
    expect(window.sessionStorage.getItem(KEY) ?? "").not.toContain("Neposlano");
  });

  it("an end heard only on the channel (no storage event) still aborts the closed panel's read", async () => {
    if (typeof BroadcastChannel === "undefined") return;
    const { state, plans, release, settle } = gatedServer(EMPTY_PLAN);
    const m = await open(plans);
    await type(question(m.el), "Neposlano pitanje prethodne sesije");
    m.close();
    await settle();
    const other = new BroadcastChannel(SESSION_END_CHANNEL);
    other.postMessage("tag-a");
    other.close();
    await vi.waitFor(() => expect(state.readSignals[1]!.aborted).toBe(true));
    await release();
    expect(state.writes).toHaveLength(0);
  });

  it("control: closed without a sign-out, the same write is sent and nothing stays unsent", async () => {
    const { state, plans, release, settle } = gatedServer(EMPTY_PLAN);
    const m = await open(plans);
    await type(question(m.el), "Pitanje zatvorenog panela");
    m.close();
    await settle();
    await release();
    await release();
    expect(state.writes).toHaveLength(1);
    expect(state.plan.question).toBe("Pitanje zatvorenog panela");
    expect(unsavedPlans.has("doc-1")).toBe(false);
  });
});
