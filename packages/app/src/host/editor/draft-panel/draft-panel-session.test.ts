// @vitest-environment jsdom
// F4-PM2-R15, review of WEB#1291: the session ends while a write's read or its PUT is still on its way. Nothing of
// that session is shown, kept or sent afterwards, and the call on its way is aborted. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ ended: false }));
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalSignedOut: () => session.ended }));

import { DraftPanelHost } from "./DraftPanelHost";
import { EMPTY_PLAN, type DraftPlan } from "./draft-model";
import { unsavedPlans } from "./unsaved-plans";
import { createWriteQueue } from "./plan-writes";
import { versionedTestApi, type PlanApi, type PlanRead, type PlanWrite } from "./plan-test-fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Mounted = { root: Root; el: HTMLElement; render: () => Promise<void> };
const mounted: Mounted[] = [];
afterEach(() => {
  session.ended = false;
  for (const m of mounted.splice(0)) { act(() => m.root.unmount()); m.el.remove(); }
  unsavedPlans.clear();
  window.sessionStorage.clear();
});

async function mount(plans: PlanApi): Promise<Mounted> {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  // Its own queue (a fresh tab): a write a test leaves pending never holds up the next test.
  const writes = createWriteQueue(() => null);
  const render = async () => { await act(async () => { root.render(createElement(DraftPanelHost, { editor: null, documentId: "doc-1", storage: null, plans: versionedTestApi(plans), writes })); }); };
  await render();
  const m = { root, el, render };
  mounted.push(m);
  return m;
}
const settle = () => act(async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const type = async (el: HTMLInputElement, value: string) => {
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
};
const question = (root: HTMLElement) => {
  const l = [...root.querySelectorAll("label")].find((x) => x.textContent === "Glavna tvrdnja rada")!;
  return document.getElementById(l.htmlFor) as HTMLInputElement;
};
const leaveField = async (el: Element) => { await act(async () => { el.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); }); };

// The first read (the panel opening) answers at once; every later read and every PUT waits for the test to let it go.
function gatedServer(initial: DraftPlan) {
  const state = { plan: initial, reads: 0, writes: [] as DraftPlan[], signals: [] as (AbortSignal | undefined)[] };
  const gates: (() => void)[] = [];
  const plans: PlanApi = {
    read: vi.fn((_d, stop) => {
      state.reads += 1;
      state.signals.push(stop);
      if (state.reads === 1) return Promise.resolve<PlanRead>({ kind: "ready", plan: state.plan });
      return new Promise<PlanRead>((resolve) => { gates.push(() => resolve({ kind: "ready", plan: state.plan })); });
    }),
    write: vi.fn((_d, plan, _k, stop) => {
      state.writes.push(plan);
      state.signals.push(stop);
      return new Promise<PlanWrite>((resolve) => { gates.push(() => { state.plan = plan; resolve("saved"); }); });
    }),
  };
  const release = async () => { for (const g of gates.splice(0)) await act(async () => { g(); }); await settle(); };
  return { state, plans, release };
}

describe("the session ends while a write is on its way (P2 DraftPanelHost.tsx:125)", () => {
  it("a read that answers after the sign-out sends no PUT and shows nothing of the plan", async () => {
    const { state, plans, release } = gatedServer({ ...EMPTY_PLAN, question: "Izmišljeno pitanje" });
    const m = await mount(plans);
    await type(question(m.el), "Neposlano pitanje prethodne sesije");
    await leaveField(question(m.el));
    await settle();
    expect(state.reads).toBe(2);
    session.ended = true;
    await m.render();
    // The read of the write was aborted at the sign-out; a fake that answers anyway still gets no PUT after it.
    expect(state.signals[1]!.aborted).toBe(true);
    await release();
    expect(state.writes).toHaveLength(0);
    expect(unsavedPlans.has("doc-1")).toBe(false);
    expect(window.sessionStorage.getItem("ductura.draft-plan-unsaved")).toBeNull();
    expect(m.el.textContent).toContain("Prijavite se ponovno");
    expect(m.el.textContent).not.toContain("Neposlano pitanje");
    expect(m.el.textContent).not.toContain("Izmišljeno pitanje");
  });
  it("a PUT on its way is aborted at the sign-out and its answer keeps nothing", async () => {
    const { state, plans, release } = gatedServer(EMPTY_PLAN);
    const m = await mount(plans);
    await type(question(m.el), "Pitanje na putu");
    await leaveField(question(m.el));
    await settle();
    await release(); // the write's read
    expect(state.writes).toHaveLength(1);
    const put = state.signals[2]!;
    expect(put.aborted).toBe(false);
    session.ended = true;
    await m.render();
    expect(put.aborted).toBe(true);
    await release();
    expect(unsavedPlans.has("doc-1")).toBe(false);
    expect(m.el.textContent).toContain("Prijavite se ponovno");
    expect(m.el.textContent).not.toContain("Plan je zapisan uz rad");
  });
  it("control: without the sign-out the same write is sent and saved", async () => {
    const { state, plans, release } = gatedServer(EMPTY_PLAN);
    const m = await mount(plans);
    await type(question(m.el), "Pitanje na putu");
    await leaveField(question(m.el));
    await settle();
    await release();
    await release();
    expect(state.plan.question).toBe("Pitanje na putu");
    expect(m.el.textContent).toContain("Plan je zapisan uz rad");
  });
});
