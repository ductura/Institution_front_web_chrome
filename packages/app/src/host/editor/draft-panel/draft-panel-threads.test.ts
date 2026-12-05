// @vitest-environment jsdom
// F4-PM2-R15, review of WEB#1284: session end in another tab, a pending edit across a reload, the migration marker
// after a retried save, old notes beyond 200, and a blur without a change. Invented data only.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ ended: false }));
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalSignedOut: () => session.ended }));

import { DraftPanelHost } from "./DraftPanelHost";
import { EMPTY_PLAN, type DraftPlan } from "./draft-model";
import { dropUnsavedMemory, unsavedPlans } from "./unsaved-plans";
import { versionedTestApi, type PlanApi, type PlanRead, type PlanWrite } from "./plan-test-fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
type Mounted = { root: Root; el: HTMLElement; render: () => Promise<void> };
const mounted: Mounted[] = [];
afterEach(() => {
  session.ended = false;
  for (const m of mounted.splice(0)) { act(() => m.root.unmount()); m.el.remove(); }
  unsavedPlans.clear();
  window.sessionStorage.clear();
});

type Store = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void };
async function mount(plans: PlanApi, storage: Store | null = null, documentId = "doc-1"): Promise<Mounted> {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  const render = async () => { await act(async () => { root.render(createElement(DraftPanelHost, { editor: null, documentId, storage, plans: versionedTestApi(plans) })); }); };
  await render();
  const m = { root, el, render };
  mounted.push(m);
  return m;
}
async function unmount(m: Mounted) {
  await act(async () => { m.root.unmount(); });
  m.el.remove();
  mounted.splice(mounted.indexOf(m), 1);
}
function server(initial: DraftPlan, answer: () => PlanWrite = () => "saved") {
  const state = { plan: initial, writes: [] as DraftPlan[] };
  const plans: PlanApi = {
    read: vi.fn(async (): Promise<PlanRead> => ({ kind: "ready", plan: state.plan })),
    write: vi.fn(async (_d, plan) => { state.writes.push(plan); const a = answer(); if (a === "saved") state.plan = plan; return a; }),
  };
  return { state, plans };
}
const type = async (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
};
const leaveField = async (el: Element) => { await act(async () => { el.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); }); };
const field = (root: HTMLElement, label: string) => {
  const l = [...root.querySelectorAll("label")].find((x) => x.textContent === label)!;
  return document.getElementById(l.htmlFor) as HTMLInputElement | HTMLTextAreaElement;
};
const button = (root: HTMLElement, text: string) => [...root.querySelectorAll("button")].find((b) => b.textContent?.includes(text))!;
const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };

describe("session ended in another tab (P1)", () => {
  it("hides the plan at once, forgets the kept copy and sends nothing more", async () => {
    const { state, plans } = server({ question: "Izmišljeno pitanje", purposes: {}, terms: [{ term: "Nit", definition: "izmišljena", kind: "term" }] });
    const m = await mount(plans);
    await type(field(m.el, "Glavna tvrdnja rada"), "Neposlano pitanje");
    expect(unsavedPlans.has("doc-1")).toBe(true);
    session.ended = true;
    await m.render();
    expect(m.el.textContent).toContain("Prijavite se ponovno");
    expect(m.el.textContent).not.toContain("Izmišljeno pitanje");
    expect(m.el.textContent).not.toContain("izmišljena");
    expect(m.el.querySelector("input, textarea")).toBeNull();
    expect(unsavedPlans.has("doc-1")).toBe(false);
    expect(window.sessionStorage.getItem("ductura.draft-plan-unsaved")).toBeNull();
    await unmount(m);
    expect(state.writes).toHaveLength(0);
  });
  it("a write refused with 401 drops the plan from the screen too", async () => {
    const { plans } = server({ ...EMPTY_PLAN, question: "Izmišljeno pitanje" }, () => "signedOut");
    const m = await mount(plans);
    await type(field(m.el, "Glavna tvrdnja rada"), "Drugo pitanje");
    await leaveField(field(m.el, "Glavna tvrdnja rada"));
    expect(m.el.textContent).toContain("Prijavite se ponovno");
    expect(m.el.querySelector("input")).toBeNull();
    expect(unsavedPlans.has("doc-1")).toBe(false);
  });
});

describe("a pending edit when the page is left (P2 :110)", () => {
  it("survives a reload with the field still focused and comes back with the save message", async () => {
    const first = server(EMPTY_PLAN);
    const m = await mount(first.plans);
    await type(field(m.el, "Glavna tvrdnja rada"), "Što je nit?");
    expect(first.state.writes).toHaveLength(0);
    expect(window.sessionStorage.getItem("ductura.draft-plan-unsaved")).toContain("Što je nit?");
    // The page goes away without a blur or an unmount: only this tab's sessionStorage remains.
    dropUnsavedMemory();
    const again = await mount(server(EMPTY_PLAN).plans);
    expect((field(again.el, "Glavna tvrdnja rada") as HTMLInputElement).value).toBe("Što je nit?");
    expect(again.el.textContent).toContain("Plan nije zapisan uz rad");
  });
  it("asks before the page is left with an unsaved change, writes it when the tab is hidden, then lets go", async () => {
    const { state, plans } = server(EMPTY_PLAN);
    const m = await mount(plans);
    await type(field(m.el, "Glavna tvrdnja rada"), "Što je nit?");
    const leave = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(leave);
    expect(leave.defaultPrevented).toBe(true);
    const visibility = Object.getOwnPropertyDescriptor(Document.prototype, "visibilityState")!;
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    try {
      await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    } finally {
      Object.defineProperty(document, "visibilityState", visibility);
    }
    expect(state.writes.at(-1)!.question).toBe("Što je nit?");
    const later = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(later);
    expect(later.defaultPrevented).toBe(false);
  });
});

describe("old notes moved into the plan (P2 :141, :136)", () => {
  const storageWith = (notes: Record<string, string>) => {
    const data = new Map<string, string>([["ductura.draft-notes.doc-1", JSON.stringify(notes)]]);
    return { data, storage: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) } };
  };
  it("marks the move done when 'Spremi ponovno' succeeds after a failed first write", async () => {
    const { data, storage } = storageWith({ [id(1)]: "stara" });
    let answer: PlanWrite = "unavailable";
    const { state, plans } = server(EMPTY_PLAN, () => answer);
    const m = await mount(plans, storage);
    expect(m.el.textContent).toContain("Plan nije zapisan uz rad");
    expect(data.has("ductura.draft-notes-migrated.doc-1")).toBe(false);
    answer = "saved";
    await click(button(m.el, "Spremi ponovno"));
    expect(state.plan.purposes).toEqual({ [id(1)]: "stara" });
    expect(data.get("ductura.draft-notes-migrated.doc-1")).toBe("1");
    await unmount(m);
    // The student empties the plan elsewhere; the old note is not brought back.
    const emptied = server(EMPTY_PLAN);
    await mount(emptied.plans, storage);
    expect(emptied.state.writes).toHaveLength(0);
  });
  it("moves at most 200 and lists the rest, kept in the browser, on every opening", async () => {
    const notes = Object.fromEntries(Array.from({ length: 205 }, (_, i) => [id(i + 1), `bilješka ${i + 1}`]));
    const { data, storage } = storageWith(notes);
    const { state, plans } = server(EMPTY_PLAN);
    const m = await mount(plans, storage);
    expect(Object.keys(state.writes[0]!.purposes)).toHaveLength(200);
    const left = m.el.querySelector("[data-draft-leftover]")!;
    expect(left.textContent).toContain("5 starih bilježaka nije preneseno");
    expect(left.querySelectorAll("li")).toHaveLength(5);
    expect(left.textContent).toContain("bilješka 205");
    await click(button(left as HTMLElement, "Prenesi u plan"));
    expect(m.el.textContent).toContain("najviše 200 svrha");
    expect(state.writes).toHaveLength(1);
    await unmount(m);
    expect(data.get("ductura.draft-notes.doc-1")).toBe(JSON.stringify(notes));
    const again = await mount(server(state.plan).plans, storage);
    expect(again.el.querySelector("[data-draft-leftover]")!.querySelectorAll("li")).toHaveLength(5);
  });
  it("a listed note moves into the plan once there is room", async () => {
    const notes = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [id(i + 1), `bilješka ${i + 1}`]));
    const { storage } = storageWith(notes);
    const kept = Object.fromEntries(Array.from({ length: 199 }, (_, i) => [id(i + 1), `bilješka ${i + 1}`]));
    storage.setItem("ductura.draft-notes-migrated.doc-1", "1");
    const { state, plans } = server({ ...EMPTY_PLAN, purposes: kept });
    const m = await mount(plans, storage);
    const left = m.el.querySelector("[data-draft-leftover]") as HTMLElement;
    expect(left.querySelectorAll("li")).toHaveLength(2);
    await click(button(left, "Prenesi u plan"));
    expect(Object.keys(state.plan.purposes)).toHaveLength(200);
    expect(m.el.querySelector("[data-draft-leftover]")!.querySelectorAll("li")).toHaveLength(1);
  });
});

describe("a plan open in two tabs (P2 :238)", () => {
  it("leaving a field without a change writes nothing over a newer plan", async () => {
    const { state, plans } = server({ ...EMPTY_PLAN, question: "staro" });
    const m = await mount(plans);
    state.plan = { ...EMPTY_PLAN, question: "novo iz druge kartice" };
    await leaveField(field(m.el, "Glavna tvrdnja rada"));
    expect(state.writes).toHaveLength(0);
    expect(state.plan.question).toBe("novo iz druge kartice");
  });
  it("a change here goes over the newer plan without undoing what the other tab saved", async () => {
    const { state, plans } = server({ question: "staro", purposes: { [id(1)]: "svrha" }, terms: [] });
    const m = await mount(plans);
    state.plan = { question: "novo iz druge kartice", purposes: { [id(1)]: "svrha", [id(2)]: "druga" }, terms: [{ term: "RAM", definition: "radna memorija", kind: "abbreviation" }] };
    await type(field(m.el, "Pojam ili kratica"), "Nit");
    await type(field(m.el, "Kako se pojam shvaća u ovom radu"), "izmišljena");
    await click(button(m.el, "Dodaj u pojmovnik"));
    expect(state.plan.question).toBe("novo iz druge kartice");
    expect(state.plan.purposes).toEqual({ [id(1)]: "svrha", [id(2)]: "druga" });
    expect(state.plan.terms.map((x) => x.term)).toEqual(["RAM", "Nit"]);
    expect((field(m.el, "Glavna tvrdnja rada") as HTMLInputElement).value).toBe("novo iz druge kartice");
  });
});

describe("the panel moves on to another work while a write is pending", () => {
  it("writes the first work's plan to the first work and leaves the second untouched", async () => {
    const written: [string, DraftPlan][] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((r) => { release = r; });
    const plans: PlanApi = {
      read: vi.fn(async (d: string): Promise<PlanRead> => ({ kind: "ready", plan: { ...EMPTY_PLAN, question: d === "doc-a" ? "pitanje a" : "pitanje b" } })),
      write: vi.fn(async (d, plan) => { written.push([d, plan]); if (written.length === 1) await gate; return "saved" as PlanWrite; }),
    };
    const el = document.createElement("div");
    document.body.append(el);
    const root = createRoot(el);
    mounted.push({ root, el, render: async () => undefined });
    const show = async (documentId: string) => { await act(async () => { root.render(createElement(DraftPanelHost, { editor: null, documentId, storage: null, plans: versionedTestApi(plans) })); }); };
    await show("doc-a");
    await type(field(el, "Glavna tvrdnja rada"), "prvo");
    await leaveField(field(el, "Glavna tvrdnja rada"));
    await type(field(el, "Glavna tvrdnja rada"), "drugo");
    await show("doc-b");
    await act(async () => { release(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(written.map(([d, p]) => [d, p.question])).toEqual([["doc-a", "prvo"], ["doc-a", "drugo"]]);
    expect((field(el, "Glavna tvrdnja rada") as HTMLInputElement).value).toBe("pitanje b");
  });
});
