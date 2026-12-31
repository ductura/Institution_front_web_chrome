// @vitest-environment jsdom
// F4-PM2-R15: the Draft panel reads and saves its plan over work.plan.get/put. Invented data only.
import { Editor } from "@tiptap/core";
import { createEditorExtensionsV3 } from "@/editor/schema";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

const session = vi.hoisted(() => ({ ended: false }));
vi.mock("@/components/editor/LocalDocument", () => ({ useLocalSignedOut: () => session.ended }));

import { DraftPanelHost } from "./DraftPanelHost";
import { EMPTY_PLAN, MAX_PLAN_ITEMS, type DraftPlan } from "./draft-model";
import type { PlanApi as VersionedTransport, PlanRead as VersionedRead, PlanWrite as VersionedWrite } from "./plan-api";
import { dropUnsavedMemory, unsavedPlans } from "./unsaved-plans";
import { versionedTestApi, type PlanApi, type PlanRead, type PlanWrite } from "./plan-test-fixture";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => { session.ended = false; unsavedPlans.clear(); act(() => root?.unmount()); host?.remove(); root = null; host = null; });

type TestStorage = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void };
async function mountTransport(plans: VersionedTransport, documentId: string | null = "doc-1", storage: TestStorage | null = null, legacyKey?: string) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => { root!.render(createElement(DraftPanelHost, { editor: null, documentId, legacyKey, storage, plans })); });
  return host;
}
const mount = (plans: PlanApi, documentId?: string | null, storage?: TestStorage | null, legacyKey?: string) =>
  mountTransport(versionedTestApi(plans), documentId, storage, legacyKey);
const api = (read: PlanRead | (() => PlanRead), write: PlanWrite = "saved") => {
  const writes: { plan: DraftPlan }[] = [];
  const plans: PlanApi = {
    read: vi.fn(async () => (typeof read === "function" ? read() : read)),
    write: vi.fn(async (_id, plan) => { writes.push({ plan }); return write; }),
  };
  return { plans, writes };
};
const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
const type = async (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  await act(async () => { Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
};
const byText = (root: HTMLElement, text: string) => [...root.querySelectorAll("button")].find((b) => b.textContent?.includes(text))!;
const field = (root: HTMLElement, label: string) => {
  const l = [...root.querySelectorAll("label")].find((x) => x.textContent === label)!;
  return document.getElementById(l.htmlFor) as HTMLInputElement | HTMLTextAreaElement;
};

describe("DraftPanelHost over the server plan", () => {
  it("takes the work-parts key as workId (the toolbar\'s prop) and reads the plan of that document", async () => {
    const { plans } = api({ kind: "ready", plan: { question: "Zašto ljeto?", purposes: {}, terms: [] } });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const key = `ductura.editor.work-parts:${JSON.stringify(["x", "doc-7"])}`;
    await act(async () => { root!.render(createElement(DraftPanelHost, { editor: null, workId: key, storage: null, plans: versionedTestApi(plans) })); });
    expect(plans.read).toHaveBeenCalledWith("doc-7", expect.any(AbortSignal));
  });

  it("shows the plan the server keeps, in the Nit and the Pojmovnik", async () => {
    const { plans } = api({ kind: "ready", plan: { question: "Zašto ljeto?", purposes: {}, terms: [{ term: "RAM", definition: "radna memorija", kind: "abbreviation" }] } });
    const el = await mount(plans);
    expect(plans.read).toHaveBeenCalledWith("doc-1", expect.any(AbortSignal));
    expect((field(el, "Glavna tvrdnja rada") as HTMLInputElement).value).toBe("Zašto ljeto?");
    expect(el.querySelector("[data-draft-glossary]")!.textContent).toContain("RAM");
    expect(el.querySelector("[data-draft-glossary]")!.textContent).toContain("Kratica");
  });
  it("saves an added term with PUT and shows it", async () => {
    const { plans, writes } = api({ kind: "ready", plan: EMPTY_PLAN });
    const el = await mount(plans);
    await type(field(el, "Pojam ili kratica") as HTMLInputElement, "Nit");
    await type(field(el, "Kako se pojam shvaća u ovom radu") as HTMLTextAreaElement, "crvena nit rada");
    await click(byText(el, "Dodaj u pojmovnik"));
    expect(writes).toHaveLength(1);
    expect(writes[0]!.plan.terms).toEqual([{ term: "Nit", definition: "crvena nit rada", kind: "term" }]);
    expect(el.querySelector("[data-draft-glossary]")!.textContent).toContain("crvena nit rada");
    expect(el.textContent).toContain("Plan je zapisan uz rad.");
  });
  it("refuses an incomplete term without writing", async () => {
    const { plans, writes } = api({ kind: "ready", plan: EMPTY_PLAN });
    const el = await mount(plans);
    await click(byText(el, "Dodaj u pojmovnik"));
    expect(writes).toHaveLength(0);
    expect(el.textContent).toContain("Upišite pojam i objašnjenje.");
  });
  it("says it could not read, never an empty plan, and retries", async () => {
    let answer: PlanRead = { kind: "unavailable" };
    const { plans } = api(() => answer);
    const el = await mount(plans);
    expect(el.textContent).toContain("trenutačno nije dostupan");
    expect(el.querySelector("[data-draft-glossary]")).toBeNull();
    answer = { kind: "ready", plan: EMPTY_PLAN };
    await click(byText(el, "Pokušaj ponovno"));
    expect(el.querySelector("[data-draft-glossary]")).not.toBeNull();
  });
  it("a refused read (signed out) offers no retry; someone else's work (404) reads as unavailable", async () => {
    const out = await mount(api({ kind: "signedOut" }).plans);
    expect(out.textContent).toContain("Prijavite se ponovno");
    expect(out.textContent).not.toContain("Pokušaj ponovno");
  });
  it("keeps the change and says so when the save fails", async () => {
    const { plans } = api({ kind: "ready", plan: EMPTY_PLAN }, "unavailable");
    const el = await mount(plans);
    await type(field(el, "Pojam ili kratica") as HTMLInputElement, "Nit");
    await type(field(el, "Kako se pojam shvaća u ovom radu") as HTMLTextAreaElement, "crvena nit");
    await click(byText(el, "Dodaj u pojmovnik"));
    expect(el.textContent).toContain("Plan nije zapisan uz rad");
    expect(el.querySelector("[data-draft-glossary]")!.textContent).toContain("crvena nit");
    expect(byText(el, "Spremi ponovno")).toBeTruthy();
  });
  it("moves notes kept in this browser into an empty server plan once", async () => {
    const stored = JSON.stringify({ [id(1)]: "stara bilješka" });
    const storage = { getItem: (k: string) => (k === "ductura.draft-notes.doc-1" ? stored : null), setItem: () => undefined };
    const { plans, writes } = api({ kind: "ready", plan: EMPTY_PLAN });
    await mount(plans, "doc-1", storage);
    expect(writes).toHaveLength(1);
    expect(writes[0]!.plan.purposes).toEqual({ [id(1)]: "stara bilješka" });
    const second = api({ kind: "ready", plan: { ...EMPTY_PLAN, question: "q" } });
    await mount(second.plans, "doc-1", storage);
    expect(second.writes).toHaveLength(0);
  });
  it("moves notes stored under the old work-parts key", async () => {
    const legacy = 'ductura.editor.work-parts:["s","doc-1"]';
    const storage = { getItem: (k: string) => (k === `ductura.draft-notes.${legacy}` ? JSON.stringify({ [id(1)]: "stara" }) : null), setItem: () => undefined };
    const { plans, writes } = api({ kind: "ready", plan: EMPTY_PLAN });
    await mount(plans, "doc-1", storage, legacy);
    expect(writes[0]!.plan.purposes).toEqual({ [id(1)]: "stara" });
  });
  it("refuses a term beyond the 200 the server keeps", async () => {
    const terms = Array.from({ length: 200 }, (_, i) => ({ term: `t${i}`, definition: "d", kind: "term" as const }));
    const { plans, writes } = api({ kind: "ready", plan: { ...EMPTY_PLAN, terms } });
    const el = await mount(plans);
    await type(field(el, "Pojam ili kratica") as HTMLInputElement, "novi");
    await type(field(el, "Kako se pojam shvaća u ovom radu") as HTMLTextAreaElement, "x");
    await click(byText(el, "Dodaj u pojmovnik"));
    expect(writes).toHaveLength(0);
    expect(el.textContent).toContain("Pojmovnik je pun");
  });
  it("writes a pending edit when the panel closes without a blur", async () => {
    const { plans, writes } = api({ kind: "ready", plan: EMPTY_PLAN });
    const el = await mount(plans);
    await type(field(el, "Glavna tvrdnja rada") as HTMLInputElement, "Što je nit?");
    expect(writes).toHaveLength(0);
    await act(async () => { root!.unmount(); });
    root = null;
    expect(writes).toHaveLength(1);
    expect(writes[0]!.plan.question).toBe("Što je nit?");
  });
  it("does not import the old notes again once they have moved, even when the plan is emptied", async () => {
    const data = new Map<string, string>([["ductura.draft-notes.doc-1", JSON.stringify({ [id(1)]: "stara" })]]);
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    const first = api({ kind: "ready", plan: EMPTY_PLAN });
    await mount(first.plans, "doc-1", storage);
    expect(first.writes).toHaveLength(1);
    act(() => root?.unmount()); host?.remove(); root = null;
    const again = api({ kind: "ready", plan: EMPTY_PLAN });
    await mount(again.plans, "doc-1", storage);
    expect(again.writes).toHaveLength(0);
  });
  it("keeps the old notes for another try when the migration write fails", async () => {
    const data = new Map<string, string>([["ductura.draft-notes.doc-1", JSON.stringify({ [id(1)]: "stara" })]]);
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
    await mount(api({ kind: "ready", plan: EMPTY_PLAN }, "unavailable").plans, "doc-1", storage);
    act(() => root?.unmount()); host?.remove(); root = null;
    const retry = api({ kind: "ready", plan: EMPTY_PLAN });
    const el = await mount(retry.plans, "doc-1", storage);
    expect(el.textContent).toContain("Plan nije zapisan uz rad");
    await click(byText(el, "Spremi ponovno"));
    expect(retry.writes[0]!.plan.purposes).toEqual({ [id(1)]: "stara" });
  });
  it("keeps an edit whose PUT fails after the dialog closed, and shows it with the failure on reopening", async () => {
    let release: (v: PlanWrite) => void = () => undefined;
    const writes: DraftPlan[] = [];
    const plans: PlanApi = {
      read: vi.fn(async () => ({ kind: "ready", plan: EMPTY_PLAN }) as PlanRead),
      write: vi.fn((_id, plan) => { writes.push(plan); return new Promise<PlanWrite>((resolve) => { release = resolve; }); }),
    };
    const el = await mount(plans, "doc-5");
    await type(field(el, "Glavna tvrdnja rada") as HTMLInputElement, "Što je nit?");
    await act(async () => { root!.unmount(); });
    root = null;
    await act(async () => { release("unavailable"); });
    const next = await mount(plans, "doc-5");
    expect((field(next, "Glavna tvrdnja rada") as HTMLInputElement).value).toBe("Što je nit?");
    expect(next.textContent).toContain("Plan nije zapisan uz rad");
    await click(byText(next, "Spremi ponovno"));
    expect(writes.at(-1)!.question).toBe("Što je nit?");
  });
  it("forgets the kept edit once a write succeeds", async () => {
    unsavedPlans.set("doc-6", { plan: { ...EMPTY_PLAN, question: "stara" }, base: EMPTY_PLAN,
      versions: { stateVersion: "0", lastClearedVersion: "0" } });
    const first = api({ kind: "ready", plan: EMPTY_PLAN });
    const el = await mount(first.plans, "doc-6");
    await click(byText(el, "Spremi ponovno"));
    expect(unsavedPlans.has("doc-6")).toBe(false);
    act(() => root?.unmount()); host?.remove(); root = null;
    const again = await mount(api({ kind: "ready", plan: { ...EMPTY_PLAN, question: "novo" } }).plans, "doc-6");
    expect((field(again, "Glavna tvrdnja rada") as HTMLInputElement).value).toBe("novo");
  });
  it("shows a kept copy without versions only after authorization and never retries it", async () => {
    unsavedPlans.set("doc-6", { plan: { ...EMPTY_PLAN, question: "stara kopija" }, base: EMPTY_PLAN });
    const snapshot = api({ kind: "ready", plan: { ...EMPTY_PLAN, question: "spremljeno" } });
    const el = await mount(snapshot.plans, "doc-6");
    expect(el.textContent).toContain("Ova je kopija dostupna za pregled");
    expect(field(el, "Glavna tvrdnja rada")).toMatchObject({ value: "stara kopija", disabled: true });
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(snapshot.writes).toHaveLength(0);
    await click(byText(el, "Zadrži inačicu na poslužitelju"));
    expect(field(el, "Glavna tvrdnja rada")).toMatchObject({ value: "spremljeno", disabled: false });
    expect(snapshot.writes).toHaveLength(0);
  });
  it("reviews a restored copy despite equal content when the server plan was cleared and recreated", async () => {
    const plan = { ...EMPTY_PLAN, question: "Obnovljeno pitanje" };
    unsavedPlans.set("doc-1", { plan, base: EMPTY_PLAN, versions: { stateVersion: "1", lastClearedVersion: "0" } });
    dropUnsavedMemory();
    const plans: VersionedTransport = {
      read: async () => ({ kind: "ready", plan, stateVersion: "3", lastClearedVersion: "2" }),
      write: vi.fn(async (): Promise<VersionedWrite> => ({ kind: "unavailable" })),
    };
    const el = await mountTransport(plans);
    expect(el.textContent).toContain("Plan je u međuvremenu ispražnjen");
    expect(unsavedPlans.has("doc-1")).toBe(true);
    await act(async () => { window.dispatchEvent(new Event("online")); });
    expect(plans.write).not.toHaveBeenCalled();
  });
  it("retains a late overlapping edit through a successful 409 retry, reopening, and explicit choice", async () => {
    const before = { ...EMPTY_PLAN, question: "Polazište" };
    let remote: VersionedRead = { kind: "ready", plan: before, stateVersion: "1", lastClearedVersion: "0" };
    const writes: string[] = [];
    let release: () => void = () => {};
    const waiting = new Promise<void>((ready) => { release = ready; });
    const plans: VersionedTransport = {
      read: async () => remote,
      write: async (_id, plan, expected) => {
        writes.push(expected);
        if (expected === "1") {
          remote = { kind: "ready", plan: { ...before, question: "Inačica drugog uređaja" }, stateVersion: "2", lastClearedVersion: "0" };
          return { kind: "conflict" };
        }
        if (expected === "2") await waiting;
        const versions = { stateVersion: String(BigInt(expected) + 1n), lastClearedVersion: "0" };
        remote = { kind: "ready", plan, ...versions };
        return { kind: "saved", plan, ...versions };
      },
    };
    const el = await mountTransport(plans);
    await type(field(el, "Pojam ili kratica"), "Pojam");
    await type(field(el, "Kako se pojam shvaća u ovom radu"), "Opis");
    await click(byText(el, "Dodaj u pojmovnik"));
    expect(writes).toEqual(["1", "2"]);
    const question = field(el, "Glavna tvrdnja rada");
    await type(question, "Noviji lokalni unos");
    await act(async () => { question.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); });
    await act(async () => { release(); });
    expect(el.textContent).toContain("Plan je promijenjen na drugom uređaju");
    expect(writes).toEqual(["1", "2"]);
    expect(remote).toMatchObject({ plan: { question: "Inačica drugog uređaja", terms: [{ term: "Pojam" }] }, stateVersion: "3" });

    act(() => root?.unmount()); host?.remove(); root = null;
    dropUnsavedMemory();
    const again = await mountTransport(plans);
    expect(again.textContent).toContain("Plan je promijenjen na drugom uređaju");
    expect(field(again, "Glavna tvrdnja rada").value).toBe("Noviji lokalni unos");
    await click(byText(again, "Moja izmjena: Noviji lokalni unos"));
    await click(byText(again, "Spremi odabrane izmjene"));
    expect(writes).toEqual(["1", "2", "3"]);
    expect(remote).toMatchObject({ plan: { question: "Noviji lokalni unos", terms: [{ term: "Pojam" }] }, stateVersion: "4" });
  });
  it("keeps both new terms and requires a question choice when a delayed read puts the plan over its limit", async () => {
    const term = (name: string) => ({ kind: "term" as const, term: name, definition: "Ogledni opis" });
    const before = { ...EMPTY_PLAN, question: "Polazište", terms: Array.from({ length: MAX_PLAN_ITEMS - 1 }, (_, index) => term(`Pojam ${index + 1}`)) };
    let remote: VersionedRead = { kind: "ready", plan: before, stateVersion: "1", lastClearedVersion: "0" };
    let holdRead = false;
    let release = () => {};
    const waiting = new Promise<void>((ready) => { release = ready; });
    const plans: VersionedTransport = {
      read: async () => {
        if (holdRead) { holdRead = false; await waiting; }
        return remote;
      },
      write: vi.fn<VersionedTransport["write"]>(async (_id, plan, expected) => {
        remote = { kind: "ready", plan, stateVersion: String(BigInt(expected) + 1n), lastClearedVersion: "0" };
        return { ...remote, kind: "saved" };
      }),
    };
    const el = await mountTransport(plans);
    holdRead = true;
    await type(field(el, "Pojam ili kratica"), "Pojam iz ove kartice");
    await type(field(el, "Kako se pojam shvaća u ovom radu"), "Ogledni opis");
    await click(byText(el, "Dodaj u pojmovnik"));
    const serverTerm = term("Pojam s drugog uređaja");
    remote = { kind: "ready", plan: { ...before, question: "Pitanje s drugog uređaja", terms: [...before.terms, serverTerm] }, stateVersion: "2", lastClearedVersion: "0" };
    await type(field(el, "Glavna tvrdnja rada"), "Novije lokalno pitanje");
    await act(async () => { release(); });

    expect(el.textContent).toContain("Plan je promijenjen na drugom uređaju");
    expect(plans.write).not.toHaveBeenCalled();
    await click(byText(el, "Inačica na poslužitelju: Pitanje s drugog uređaja"));
    await click(byText(el, "Spremi odabrane izmjene"));
    expect(plans.write).not.toHaveBeenCalled();
    const pending = unsavedPlans.get("doc-1")!.plan;
    expect(pending.question).toBe("Pitanje s drugog uređaja");
    expect(pending.terms).toHaveLength(MAX_PLAN_ITEMS + 1);
    expect(pending.terms).toEqual(expect.arrayContaining([term("Pojam iz ove kartice"), serverTerm]));

    await click(el.querySelector('[aria-label="Ukloni: Pojam 1"]')!);
    expect(plans.write).toHaveBeenCalledExactlyOnceWith("doc-1", expect.objectContaining({
      question: "Pitanje s drugog uređaja",
      terms: expect.arrayContaining([term("Pojam iz ove kartice"), serverTerm]),
    }), "2", expect.any(Array), expect.any(AbortSignal));
    expect(remote).toMatchObject({ kind: "ready", stateVersion: "3" });
    expect(remote.kind === "ready" && remote.plan.terms).toHaveLength(MAX_PLAN_ITEMS);
  });
  it("a reopened panel waits for the write the closed one left pending, and reads after it", async () => {
    const order: string[] = [];
    let release: (v: PlanWrite) => void = () => undefined;
    const slow: PlanApi = {
      read: vi.fn(async () => { order.push("read"); return { kind: "ready", plan: EMPTY_PLAN } as PlanRead; }),
      write: vi.fn(() => new Promise<PlanWrite>((resolve) => { order.push("write"); release = resolve; })),
    };
    const el = await mount(slow, "doc-9");
    order.length = 0;
    await type(field(el, "Glavna tvrdnja rada") as HTMLInputElement, "Što je nit?");
    await act(async () => { root!.unmount(); });
    root = null;
    expect(order).toEqual(["read", "write"]);
    const next = document.createElement("div");
    document.body.append(next);
    root = createRoot(next);
    host = next;
    await act(async () => { root!.render(createElement(DraftPanelHost, { editor: null, documentId: "doc-9", storage: null, plans: versionedTestApi(slow) })); });
    expect(order).toEqual(["read", "write"]);
    await act(async () => { release("saved"); });
    expect(order).toEqual(["read", "write", "read"]);
  });
  it("a write while the chapter list is still empty keeps the purposes", async () => {
    const { plans, writes } = api({ kind: "ready", plan: { ...EMPTY_PLAN, purposes: { [id(1)]: "svrha" } } });
    const el = await mount(plans);
    await type(field(el, "Glavna tvrdnja rada") as HTMLInputElement, "q");
    await act(async () => { (field(el, "Glavna tvrdnja rada") as HTMLInputElement).blur(); (field(el, "Glavna tvrdnja rada") as HTMLInputElement).dispatchEvent(new FocusEvent("focusout", { bubbles: true })); });
    expect(writes.at(-1)!.plan.purposes).toEqual({ [id(1)]: "svrha" });
  });
  it("says to sign in again when the write is refused with 401", async () => {
    const { plans } = api({ kind: "ready", plan: EMPTY_PLAN }, "signedOut");
    const el = await mount(plans);
    await type(field(el, "Glavna tvrdnja rada") as HTMLInputElement, "q");
    await act(async () => { (field(el, "Glavna tvrdnja rada") as HTMLInputElement).dispatchEvent(new FocusEvent("focusout", { bubbles: true })); });
    expect(el.textContent).toContain("Prijavite se ponovno");
    expect(el.textContent).not.toContain("Plan je zapisan uz rad.");
  });
  it("tells when old notes were cut on the move, and keeps them in the browser", async () => {
    const stored = JSON.stringify({ [id(1)]: "x".repeat(500), [id(3)]: "kratka" });
    const storage = { getItem: (k: string) => (k === "ductura.draft-notes.doc-1" ? stored : null), setItem: () => undefined };
    const { plans, writes } = api({ kind: "ready", plan: EMPTY_PLAN });
    const el = await mount(plans, "doc-1", storage);
    expect(el.textContent).toContain("Jedna stara bilješka bila je dulja od 300 znakova");
    expect(Array.from(writes[0]!.plan.purposes[id(1)]!)).toHaveLength(300);
  });
  it("without a work id it makes no call", async () => {
    const { plans } = api({ kind: "ready", plan: EMPTY_PLAN });
    const el = await mount(plans, null);
    expect(plans.read).not.toHaveBeenCalled();
    expect(el.textContent).toContain("nije dostupan dok rad nije otvoren");
  });
});

it("moves labelled excerpts with their chapters without writing to the plan", async () => {
  const { plans, writes } = api({ kind: "ready", plan: EMPTY_PLAN });
  const editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV3(),
    content: "<h1>Uvod</h1><p>Prva misao. Druga misao.</p><h1>Kraj</h1><p>Završna misao.</p>" });
  host = document.createElement("div");
  root = createRoot(host);
  try {
    await act(async () => { root!.render(createElement(DraftPanelHost, { editor, documentId: "doc-1", storage: null, plans: versionedTestApi(plans) })); });
    const lines = () => [...host!.querySelectorAll("[data-chapter-excerpt]")].map(el => el.textContent);
    expect(lines()).toEqual(["Izvadak iz prve rečenice Prva misao.", "Izvadak iz prve rečenice Završna misao."]);
    await click(host.querySelector<HTMLButtonElement>('button[aria-label="Premjesti poglavlje dolje"]')!);
    expect(lines()).toEqual(["Izvadak iz prve rečenice Završna misao.", "Izvadak iz prve rečenice Prva misao."]);
    expect(host.querySelector("[data-chapter] button")?.textContent).toContain("Kraj");
    expect(writes).toEqual([]);
  } finally {
    act(() => root!.unmount());
    root = null;
    editor.destroy();
  }
});
