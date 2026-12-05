// @vitest-environment jsdom
// F4-PM2-R15, review of WEB#1289: a merged plan beyond the server's 200, two tabs saving at once, leaving the page
// after the dialog closed with an unsaved plan, and the chapter controls while the plan cannot be read. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const outline = vi.hoisted(() => ({
  entries: [
    { key: "00000000-0000-4000-8000-000000000001", number: "1", title: "Izmišljeni uvod", level: 1 },
    { key: "00000000-0000-4000-8000-000000000002", number: "2", title: "Izmišljena razrada", level: 1 },
  ],
  moves: [] as [string, string][],
}));
vi.mock("../../../../../editor-core/src/outline/index.ts", async (original) => {
  const real = await original<typeof import("../../../../../editor-core/src/outline/index.ts")>();
  const snapshot = { ...real.EMPTY_TOC, entries: outline.entries, editable: true };
  return {
    ...real,
    createTocStore: () => ({ subscribe: () => () => {}, getSnapshot: () => snapshot }),
    moveChapterInEditor: (_e: unknown, direction: string, key: string) => { outline.moves.push([direction, key]); return true; },
    goToHeading: () => true,
  };
});
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalSignedOut: () => false }));

import { DraftPanelHost } from "./DraftPanelHost";
import { EMPTY_PLAN, type DraftPlan, type PlanTerm } from "./draft-model";
import { unsavedPlans } from "./unsaved-plans";
import { createWriteQueue, type WriteQueue } from "./plan-writes";
import { versionedTestApi, type PlanApi, type PlanRead, type PlanWrite } from "./plan-test-fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Mounted = { root: Root; el: HTMLElement };
const mounted: Mounted[] = [];
afterEach(() => {
  for (const m of mounted.splice(0)) { act(() => m.root.unmount()); m.el.remove(); }
  unsavedPlans.clear();
  window.sessionStorage.clear();
  outline.moves.length = 0;
});

async function mount(plans: PlanApi, writes?: WriteQueue, editor: object | null = null): Promise<Mounted> {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  await act(async () => { root.render(createElement(DraftPanelHost, { editor: editor as never, documentId: "doc-1", storage: null, plans: versionedTestApi(plans), writes })); });
  const m = { root, el };
  mounted.push(m);
  return m;
}
async function unmount(m: Mounted) {
  await act(async () => { m.root.unmount(); });
  m.el.remove();
  mounted.splice(mounted.indexOf(m), 1);
}
const settle = () => act(async () => { for (let i = 0; i < 5; i += 1) await new Promise((r) => setTimeout(r, 0)); });
const type = async (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
};
const field = (root: HTMLElement, label: string) => {
  const l = [...root.querySelectorAll("label")].find((x) => x.textContent === label)!;
  return document.getElementById(l.htmlFor) as HTMLInputElement | HTMLTextAreaElement;
};
const button = (root: HTMLElement, text: string) => [...root.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
const click = async (el: Element | undefined) => { await act(async () => { (el as HTMLElement).click(); }); };
const addTerm = async (el: HTMLElement, term: string, definition: string) => {
  await type(field(el, "Pojam ili kratica"), term);
  await type(field(el, "Kako se pojam shvaća u ovom radu"), definition);
  await click(button(el, "Dodaj u pojmovnik"));
};
const leaving = () => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
const terms = (n: number, from = 0): PlanTerm[] => Array.from({ length: n }, (_, i) => ({ term: `Pojam ${from + i + 1}`, definition: "izmišljeno", kind: "term" }));

function server(initial: DraftPlan) {
  const state = { plan: initial, writes: [] as DraftPlan[], answer: "saved" as PlanWrite };
  const plans: PlanApi = {
    read: vi.fn(async (): Promise<PlanRead> => ({ kind: "ready", plan: state.plan })),
    write: vi.fn(async (_d, plan) => { state.writes.push(plan); if (state.answer === "saved") state.plan = plan; return state.answer; }),
  };
  return { state, plans };
}

describe("a merged plan beyond the server's 200 (P2 draft-model.ts:176)", () => {
  it("is not sent: every entry is shown with the reason, kept, and saved once there is room", async () => {
    const { state, plans } = server({ ...EMPTY_PLAN, terms: terms(199) });
    const m = await mount(plans);
    // Another tab saved the 200th term after this panel read the plan.
    state.plan = { ...state.plan, terms: [...state.plan.terms, { term: "Iz druge kartice", definition: "izmišljeno", kind: "term" }] };
    await addTerm(m.el, "Odavde", "izmišljeno");
    expect(state.writes).toHaveLength(0);
    expect(m.el.textContent).toContain("više od 200 unosa");
    expect(m.el.textContent).toContain("Iz druge kartice");
    expect(m.el.textContent).toContain("Odavde");
    expect(unsavedPlans.get("doc-1")!.plan.terms).toHaveLength(201);
    expect(leaving()).toBe(true);
    await click(m.el.querySelector('button[aria-label="Ukloni: Pojam 1"]')!);
    expect(state.writes).toHaveLength(1);
    const saved = state.writes[0]!.terms.map((x) => x.term);
    expect(saved).toHaveLength(200);
    expect(saved).toContain("Iz druge kartice");
    expect(saved).toContain("Odavde");
    expect(saved).not.toContain("Pojam 1");
    expect(m.el.textContent).not.toContain("više od 200 unosa");
    expect(unsavedPlans.has("doc-1")).toBe(false);
  });
});

// Two tabs, each with its own queue (its own JavaScript context); `locks` is the browser's lock manager they share.
async function twoTabs(locks: (() => { request: (name: string, task: () => Promise<unknown>) => Promise<unknown> }) | null) {
  const state = { plan: EMPTY_PLAN as DraftPlan };
  const gates: (() => void)[] = [];
  const plans: PlanApi = {
    read: vi.fn(async (): Promise<PlanRead> => ({ kind: "ready", plan: state.plan })),
    write: vi.fn((_d, plan) => new Promise<PlanWrite>((resolve) => { gates.push(() => { state.plan = plan; resolve("saved"); }); })),
  };
  const a = await mount(plans, createWriteQueue(locks ?? (() => null)));
  const b = await mount(plans, createWriteQueue(locks ?? (() => null)));
  await type(field(a.el, "Glavna tvrdnja rada"), "Izmišljeno pitanje iz kartice A");
  await act(async () => { field(a.el, "Glavna tvrdnja rada").dispatchEvent(new FocusEvent("focusout", { bubbles: true })); });
  await settle();
  await addTerm(b.el, "Iz kartice B", "izmišljeno");
  await settle();
  const waiting = gates.length;
  while (gates.length > 0) { const open = gates.splice(0); for (const g of open) await act(async () => { g(); }); await settle(); }
  return { state, waiting };
}
function lockManager() {
  const held = new Map<string, Promise<unknown>>();
  const names: string[] = [];
  return { names, request: (name: string, task: () => Promise<unknown>) => {
    names.push(name);
    const run = (held.get(name) ?? Promise.resolve()).then(task);
    held.set(name, run.catch(() => undefined));
    return run;
  } };
}

describe("two tabs save at once (P2 DraftPanelHost.tsx:129)", () => {
  it("the second tab reads only after the first tab's PUT, so neither change is lost", async () => {
    const locks = lockManager();
    const { state, waiting } = await twoTabs(() => locks);
    // Tab B waited for the lock: it had not read the plan, let alone written it, while A's PUT was pending.
    expect(waiting).toBe(1);
    expect(locks.names).toEqual(["ductura.draft-plan.doc-1", "ductura.draft-plan.doc-1"]);
    expect(state.plan.question).toBe("Izmišljeno pitanje iz kartice A");
    expect(state.plan.terms.map((x) => x.term)).toEqual(["Iz kartice B"]);
  });
  it("control: without a lock shared by the tabs, the later PUT undoes the other tab's saved change", async () => {
    const { state, waiting } = await twoTabs(null);
    expect(waiting).toBe(2);
    expect(state.plan.question).toBeNull();
  });
  it("the tab's queue uses the browser's lock manager when there is one", async () => {
    const locks = lockManager();
    Object.defineProperty(navigator, "locks", { configurable: true, value: locks });
    try {
      expect(await createWriteQueue().run("doc-9", async () => "done")).toBe("done");
      expect(locks.names).toEqual(["ductura.draft-plan.doc-9"]);
    } finally {
      delete (navigator as { locks?: unknown }).locks;
    }
  });
});

describe("leaving the page after the dialog closed (P2 DraftPanelHost.tsx:177)", () => {
  it("still asks while a closed panel's plan failed to save, and no longer once it is saved", async () => {
    const { state, plans } = server(EMPTY_PLAN);
    state.answer = "unavailable";
    const m = await mount(plans);
    await addTerm(m.el, "Izvanmrežno", "izmišljeno");
    expect(m.el.textContent).toContain("Plan nije zapisan uz rad");
    await unmount(m);
    expect(leaving()).toBe(true);
    state.answer = "saved";
    const again = await mount(plans);
    await click(button(again.el, "Spremi ponovno"));
    expect(state.plan.terms.map((x) => x.term)).toEqual(["Izvanmrežno"]);
    expect(leaving()).toBe(false);
  });
  it("still asks while a closed panel's PUT is pending", async () => {
    let release: (a: PlanWrite) => void = () => {};
    const plans: PlanApi = {
      read: async () => ({ kind: "ready", plan: EMPTY_PLAN }),
      write: () => new Promise<PlanWrite>((resolve) => { release = resolve; }),
    };
    const m = await mount(plans);
    await addTerm(m.el, "Na putu", "izmišljeno");
    await unmount(m);
    expect(leaving()).toBe(true);
    await act(async () => { release("saved"); });
    await settle();
    expect(leaving()).toBe(false);
  });
  it("writes a kept change again when the browser is back online", async () => {
    const { state, plans } = server(EMPTY_PLAN);
    state.answer = "unavailable";
    const m = await mount(plans);
    await addTerm(m.el, "Natrag na mreži", "izmišljeno");
    state.answer = "saved";
    await act(async () => { window.dispatchEvent(new Event("online")); });
    await settle();
    expect(state.plan.terms.map((x) => x.term)).toEqual(["Natrag na mreži"]);
    expect(m.el.textContent).toContain("Plan je zapisan uz rad");
  });
});

describe("the plan cannot be read (P2 DraftPanelHost.tsx:236)", () => {
  it("keeps the chapter list and its moves; only the plan's own fields wait, with a retry", async () => {
    let answer: PlanRead = { kind: "unavailable" };
    const plans: PlanApi = { read: async () => answer, write: async () => "saved" };
    const m = await mount(plans, undefined, {});
    expect(m.el.textContent).toContain("Plan rada trenutačno nije dostupan");
    expect(m.el.textContent).toContain("1. Izmišljeni uvod");
    expect(m.el.textContent).toContain("2. Izmišljena razrada");
    expect(m.el.querySelector("textarea, input")).toBeNull();
    expect(m.el.querySelector("[data-draft-glossary]")).toBeNull();
    await click(m.el.querySelector(`[data-chapter="${outline.entries[0]!.key}"]`)!.querySelector("button[aria-keyshortcuts='Alt+Shift+ArrowDown']")!);
    expect(outline.moves).toEqual([["down", outline.entries[0]!.key]]);
    expect(m.el.textContent).toContain("Poglavlje je pomaknuto");
    answer = { kind: "ready", plan: EMPTY_PLAN };
    await click(button(m.el, "Pokušaj ponovno"));
    expect(m.el.querySelector("[data-draft-glossary]")).not.toBeNull();
    expect(m.el.textContent).not.toContain("trenutačno nije dostupan");
  });
});
