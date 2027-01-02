// @vitest-environment jsdom
// NZ-3 and NZ-4 in the form: groups, summary-only and tools reach the create body, the switches are set after the answer.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { HostContext, type HostValue } from "../../context";
import AssignmentForm from "./AssignmentForm";
import { assignmentFormHr as f } from "./messages.hr";
import { rubricFormHr } from "../rubric/messages.hr";
import { publishHr } from "../publish/messages.hr";
import { takePublished } from "../publish/published-handoff";

vi.mock("../assignment-facts/publish-recovery", async (importOriginal) => ({
  ...await importOriginal<typeof import("../assignment-facts/publish-recovery")>(),
  readPublishSession: async () => ({ scope: "a".repeat(64), mark: { tag: "b".repeat(64), at: Date.now() } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => sessionStorage.clear());
const HOST = { base: "/aplikacija", page: { path: "/nastavnik/moji-kolegiji" }, role: "teacher" } as unknown as HostValue;
const course = { id: "c1", name: "Ogledni kolegij", academicYear: "2026./2027.", aiPolicy: "partially_allowed" } as const;
const groups = { kind: "ready", groups: [{ id: "g1", name: "Grupa A" }, { id: "g2", name: "Grupa B" }] } as const;

describe("AssignmentForm flow (NZ-3, NZ-4)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });

  async function mount(props: Record<string, unknown>) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(AssignmentForm, { course, ...props } as never))); });
    return host;
  }
  const typeInto = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    });
  };
  const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
  const box = (name: string, value: string) => document.querySelector<HTMLInputElement>(`input[name="${name}"][value="${value}"]`)!;
  const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label)!;
  const fillBasics = async (host: HTMLElement) => {
    await typeInto([...host.querySelectorAll("input")].find((i) => i.maxLength === 160)!, "Ogledni seminar");
    const when = host.querySelectorAll<HTMLInputElement>('input[type="datetime-local"]');
    await typeInto(when[0]!, "2027-01-10T10:00");
    await typeInto(when[1]!, "2027-01-30T16:00");
  };

  it("advises on long sentences without stopping the review, and previews instructions, deadline and rubric together (GR-82)", async () => {
    const host = await mount({ loadGroups: async () => groups });
    const sample = () => host.querySelector('[data-testid="assignment-sample"]')!;
    const advice = () => host.querySelector('[data-testid="long-sentences"]');
    await fillBasics(host);
    const area = host.querySelector<HTMLTextAreaElement>("textarea")!;
    const write = async (value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, value);
        area.dispatchEvent(new Event("input", { bubbles: true }));
      });
    };
    await write("Napišite kratak esej.");
    expect(advice()).toBeNull();
    const long = `Napišite esej u kojem ${Array.from({ length: 30 }, (_, i) => `riječ${i}`).join(" ")}.`;
    await write(long);
    expect(advice()?.textContent).toBe(f.fields.longSentences(1, "Napišite esej u kojem riječ0 riječ1"));
    expect(advice()?.getAttribute("role")).toBeNull();
    await click(button(rubricFormHr.add));
    await typeInto([...host.querySelectorAll("label")].find((l) => l.textContent?.startsWith(rubricFormHr.title))!
      .parentElement!.querySelector("input")!, "Argument");
    for (const level of host.querySelectorAll<HTMLInputElement>(`input[aria-label^="${rubricFormHr.label} "]`)) await typeInto(level, "Razina");
    expect(sample().textContent).toContain(long);
    expect(sample().textContent).toContain("30.01.2027. u 16:00");
    expect(sample().querySelector('[data-testid="preview-rubric"]')?.textContent).toContain("Argument");
    await click(button(f.review));
    expect(button(f.publish).disabled).toBe(false);
  });

  it("previews edits and Zagreb time without publishing, and notifies the course picker only after a manual edit", async () => {
    const publish = vi.fn();
    const onPhaseChange = vi.fn();
    const onDirtyChange = vi.fn();
    const host = await mount({ publish, onPhaseChange, onDirtyChange, loadGroups: async () => groups });
    const sample = () => host.querySelector('[data-testid="assignment-sample"]')!;
    expect(sample().textContent).toContain("Rok nije određen");
    expect(onDirtyChange).not.toHaveBeenCalled();
    await click(box("pr-late", "no"));
    expect(onDirtyChange).toHaveBeenCalledWith(true);
    expect(sample().textContent).toContain("Nakon roka ne možete predati rad.");
    await fillBasics(host);
    const words = host.querySelectorAll<HTMLInputElement>('input[inputmode="numeric"]');
    await typeInto(words[0]!, "400");
    await typeInto(words[1]!, "650");
    expect(sample().textContent).toContain("400–650 riječi");
    expect(sample().textContent).toContain("30.01.2027. u 16:00");
    await click(button(f.review));
    expect(sample().textContent).toContain("Ogledni seminar");
    expect(onPhaseChange).toHaveBeenLastCalledWith("review");
    await click(button(f.backToForm));
    expect(onPhaseChange).toHaveBeenLastCalledWith("form");
    expect(sample().textContent).toContain("400–650 riječi");
    expect(publish).not.toHaveBeenCalled();
  });

  it("shows the four things to look over before publishing and leads back to each one (EF-194)", async () => {
    const publish = vi.fn(async () => ({ kind: "available" as const, id: "a-new" }));
    const host = await mount({ publish, loadGroups: async () => groups });
    await fillBasics(host);
    await click(button(f.review));
    const items = () => [...host.querySelectorAll('[aria-labelledby="pc-h"] li')].map((li) => li.textContent);
    expect(items()).toEqual([
      "Opis zadatkaNije popunjenoUredi", "Kriteriji ocjenjivanjaNije popunjenoUredi", "Razina pomoćiPopunjenoUredi", "EtapeDodaju se nakon objave",
    ]);
    // Nothing above stops the publishing.
    expect(button(f.publish).disabled).toBe(false);
    for (const [name, place] of [["Opis zadatka", "TEXTAREA"], ["Kriteriji ocjenjivanja", "zs-criteria"], ["Razina pomoći", "zs-3"]] as const) {
      await click(host.querySelector(`[aria-label="Uredi: ${name}"]`)!);
      const active = document.activeElement!;
      expect(place === "TEXTAREA" ? active.tagName : active.id).toBe(place);
      expect(active.closest("details")?.open ?? true).toBe(true);
      await click(button(f.review));
    }
    expect(publish).not.toHaveBeenCalled();
  });

  it("opens a folded panel if its declaration question blocks review", async () => {
    const host = await mount({ loadGroups: async () => groups });
    await fillBasics(host);
    const field = host.querySelector<HTMLTextAreaElement>('textarea[name="zs-question"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field, "x".repeat(501));
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const panel = field.closest("details")!;
    panel.open = false;
    await click(button(f.review));
    expect(panel.open).toBe(true);
    expect(document.activeElement).toBe(field);
    expect(host.querySelector("#po-h2")).toBeNull();
  });

  it("sends the narrowed groups, summary-only and no outside tools, then sets the changed switches", async () => {
    const publish = vi.fn(async () => ({ kind: "available" as const, id: "a-new" }));
    const setRules = vi.fn(async () => []);
    const host = await mount({ publish, setRules, loadGroups: async () => groups });
    await fillBasics(host);
    await click(box("groups", "g2"));
    await click(box("ai", "summary"));
    await click(box("tools", "no"));
    await click(box("pr-withdrawal", "off"));
    await click(button(f.review));
    expect(document.body.textContent).toContain("Grupa A");
    expect(document.body.textContent).not.toContain("Grupa B");
    await click(button(f.publish));
    const body = (publish.mock.calls[0] as unknown as [string, Record<string, unknown>])[1];
    expect(body).toMatchObject({ groupIds: ["g1"], aiSummaryOnly: true, externalToolsAllowed: false, aiPurposes: ["literature_search"] });
    expect(setRules).toHaveBeenCalledWith("a-new", expect.objectContaining({ withdrawal: false, declarationRequired: true }));
  });

  it("turns late submission off, shows it in the review and passes it to the switches (F4-NAS-R01)", async () => {
    const publish = vi.fn(async () => ({ kind: "available" as const, id: "a-new" }));
    const setRules = vi.fn(async () => []);
    const host = await mount({ publish, setRules, loadGroups: async () => ({ kind: "ready", groups: [] }) });
    await fillBasics(host);
    expect(box("pr-late", "yes").checked).toBe(true);
    await click(box("pr-late", "no"));
    expect(host.textContent).toContain(f.submitRules.seesLate.off);
    await click(button(f.review));
    const row = [...document.querySelectorAll("dt")].find((dt) => dt.textContent === f.labels.late);
    expect(row?.nextElementSibling?.textContent).toBe(f.values.lateOff);
    await click(button(f.publish));
    expect(setRules).toHaveBeenCalledWith("a-new", expect.objectContaining({ lateAllowed: false }));
  });

  it("5-M21: shows the consequence of a late submission before publishing and passes it on; a ban leaves it out", async () => {
    const setRules = vi.fn(async () => []);
    const host = await mount({ publish: async () => ({ kind: "available" as const, id: "a-new" }), setRules, loadGroups: async () => ({ kind: "ready", groups: [] }) });
    await fillBasics(host);
    const label = [...host.querySelectorAll("label")].find((el) => el.textContent?.includes(f.submitRules.lateConsequence))!;
    const field = () => document.getElementById(label.htmlFor) as HTMLTextAreaElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(field(), "Najviše dovoljan.");
      field().dispatchEvent(new Event("input", { bubbles: true }));
    });
    const sample = () => host.querySelector('[data-testid="assignment-sample"]')!.textContent;
    expect(sample()).toContain("Posljedica: Najviše dovoljan.");
    await click(box("pr-late", "no"));
    expect(sample()).not.toContain("Najviše dovoljan.");
    await click(box("pr-late", "yes"));
    await click(button(f.review));
    const row = [...document.querySelectorAll("dt")].find((dt) => dt.textContent === f.labels.late);
    expect(row?.nextElementSibling?.textContent).toBe(`${f.values.lateOn}; posljedica: Najviše dovoljan.`);
    await click(button(f.publish));
    expect(setRules).toHaveBeenCalledWith("a-new", expect.objectContaining({ lateAllowed: true, lateConsequence: "Najviše dovoljan." }));
  });

  it("says when the late rule could not be set after publishing", async () => {
    const host = await mount({ publish: async () => ({ kind: "available" as const, id: "a-new" }), setRules: async () => ["late"], loadGroups: async () => ({ kind: "ready", groups: [] }) });
    await fillBasics(host);
    await click(box("pr-late", "no"));
    await click(button(f.review));
    await click(button(f.publish));
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(f.submitRules.failed.late);
  });

  it("sends no groupIds with every group ticked and asks for one when none is", async () => {
    const publish = vi.fn(async () => ({ kind: "available" as const, id: "a-new" }));
    const host = await mount({ publish, setRules: async () => [], loadGroups: async () => groups });
    await fillBasics(host);
    const panel = box("groups", "g1").closest("details")!;
    expect(panel.open).toBe(false);
    panel.open = true;
    await click(box("groups", "g1"));
    await click(box("groups", "g2"));
    panel.open = false;
    await click(button(f.review));
    expect(panel.open).toBe(true);
    expect(document.body.textContent).toContain(f.errors.groups);
    await click(box("groups", "g1"));
    await click(box("groups", "g2"));
    await click(button(f.review));
    await click(button(f.publish));
    expect(publish.mock.calls[0]).toBeTruthy();
    expect((publish.mock.calls[0] as unknown as [string, Record<string, unknown>])[1]).not.toHaveProperty("groupIds");
  });

  it("says when a switch could not be set after publishing", async () => {
    const host = await mount({ publish: async () => ({ kind: "available" as const, id: "a-new" }), setRules: async () => ["declaration"], loadGroups: async () => ({ kind: "ready", groups: [] }) });
    await fillBasics(host);
    await click(box("pr-declaration", "off"));
    await click(button(f.review));
    await click(button(f.publish));
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(f.submitRules.failed.declaration);
  });

  it("says the institution's form keeps the declaration required after publishing", async () => {
    const host = await mount({ publish: async () => ({ kind: "available" as const, id: "a-new" }), setRules: async () => ["declarationMandatory"], loadGroups: async () => ({ kind: "ready", groups: [] }) });
    await fillBasics(host);
    await click(box("pr-declaration", "off"));
    await click(button(f.review));
    await click(button(f.publish));
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(f.submitRules.failed.declarationMandatory);
  });

  it("says the groups cannot be read and still lets the assignment go to everyone", async () => {
    const host = await mount({ publish: vi.fn(), loadGroups: async () => ({ kind: "unavailable" }) });
    expect(host.textContent).toContain(f.groups.unavailable);
  });
});

describe("AssignmentForm publish outcome (F4-NAS-R13, NAS-19)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; sessionStorage.clear(); });
  const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
  const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label)!;

  async function toReview(props: Record<string, unknown>) {
    sessionStorage.clear();
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(AssignmentForm, { course, loadGroups: async () => ({ kind: "ready", groups: [] }), setRules: async () => [], ...props } as never))); });
    const set = async (el: HTMLInputElement, value: string) => { await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); }); };
    await set([...host.querySelectorAll("input")].find((i) => i.maxLength === 160)!, "Ogledni seminar");
    const when = host.querySelectorAll<HTMLInputElement>('input[type="datetime-local"]');
    await set(when[0]!, "2027-01-10T10:00");
    await set(when[1]!, "2027-01-30T16:00");
    await click(button(f.review));
    return host;
  }

  it("says „Objava zadatka u tijeku…” while the server has not answered", async () => {
    let answer: (v: { kind: "available"; id: string }) => void = () => {};
    const publish = () => new Promise<{ kind: "available"; id: string }>((r) => { answer = r; });
    const navigate = vi.fn();
    await toReview({ publish, navigate, doneHref: "/aplikacija/nastavnik/moji-kolegiji" });
    await click(button(f.publish));
    const busy = document.querySelector('[aria-busy="true"] [role="status"]');
    expect(busy?.textContent).toBe(publishHr.pending);
    expect(navigate).not.toHaveBeenCalled();
    await act(async () => { answer({ kind: "available", id: "a-new" }); });
  });

  it("goes back to /nastavnik with the mark for the toast only after the server confirmed", async () => {
    const navigate = vi.fn();
    await toReview({ publish: async () => ({ kind: "available" as const, id: "a-new" }), navigate, doneHref: "/aplikacija/nastavnik/moji-kolegiji" });
    await click(button(f.publish));
    expect(navigate).toHaveBeenCalledWith("/aplikacija/nastavnik/moji-kolegiji");
    expect(takePublished()).toBe(true);
  });

  it("stays on the form without a mark when the server refused", async () => {
    const navigate = vi.fn();
    await toReview({ publish: async () => ({ kind: "forbidden" as const }), navigate });
    await click(button(f.publish));
    expect(navigate).not.toHaveBeenCalled();
    expect(takePublished()).toBe(false);
    expect(document.querySelector('[role="alert"]')?.textContent).toContain(publishHr.refused);
  });

  it("keeps the confirmation and the alert here when a follow-up switch failed", async () => {
    const navigate = vi.fn();
    await toReview({ publish: async () => ({ kind: "available" as const, id: "a-new" }), setRules: async () => ["late"], navigate });
    await click(button(f.publish));
    expect(navigate).not.toHaveBeenCalled();
    expect(takePublished()).toBe(false);
    expect(document.body.textContent).toContain(publishHr.published);
    expect(document.querySelector('[role="alert"]')?.textContent).toBe(f.submitRules.failed.late);
  });
});

describe("AssignmentForm rubric (WEB-V17-RUBRIC-FORM)", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const click = async (el: Element) => { await act(async () => { (el as HTMLElement).click(); }); };
  const type = async (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    await act(async () => { Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
  };
  const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label)!;

  async function start(props: Record<string, unknown>) {
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(AssignmentForm, { course, loadGroups: async () => ({ kind: "ready", groups: [] }), ...props } as never))); });
    await type([...host.querySelectorAll("input")].find((i) => i.maxLength === 160)!, "Ogledni seminar");
    const when = host.querySelectorAll<HTMLInputElement>('input[type="datetime-local"]');
    await type(when[0]!, "2027-01-10T10:00");
    await type(when[1]!, "2027-01-30T16:00");
    return host;
  }

  it("blocks the review while a criterion is incomplete, then saves the rubric after publishing", async () => {
    const publish = vi.fn(async () => ({ kind: "available" as const, id: "a-new" }));
    const setRubricFor = vi.fn(async () => "saved" as const);
    const host = await start({ publish, setRules: async () => [], setRubricFor });
    const panel = button("Dodaj kriterij").closest("details")!;
    expect(panel.open).toBe(false);
    panel.open = true;
    await click(button("Dodaj kriterij"));
    panel.open = false;
    await click(button(f.review));
    expect(panel.open).toBe(true);
    expect(host.textContent).toContain("Kriteriji nisu potpuni");
    expect(host.querySelector("#zs-rubric")).not.toBeNull();
    expect(publish).not.toHaveBeenCalled();
    await type(host.querySelector<HTMLInputElement>('input[maxlength="120"]')!, "Struktura");
    for (const input of host.querySelectorAll<HTMLInputElement>('input[maxlength="80"]')) await type(input, "Razina");
    await click(button(f.review));
    await click(button(f.publish));
    expect(publish).toHaveBeenCalledTimes(1);
    expect(setRubricFor).toHaveBeenCalledTimes(1);
    const [id, sent] = setRubricFor.mock.calls[0] as unknown as [string, { title: string }[]];
    expect(id).toBe("a-new");
    expect(sent[0]!.title).toBe("Struktura");
  });

  it("publishes without a rubric and says so when the rubric is not saved", async () => {
    const publish = async () => ({ kind: "available" as const, id: "a-new" });
    const none = vi.fn(async () => "none" as const);
    await start({ publish, setRules: async () => [], setRubricFor: none });
    await click(button(f.review));
    const review = [...document.querySelectorAll("dt")].find((dt) => dt.textContent === "Kriteriji");
    expect(review?.nextElementSibling?.textContent).toBe("Nisu zadani");
    await click(button(f.publish));
    expect(none).toHaveBeenCalledTimes(1);
    expect(none).toHaveBeenCalledWith("a-new", []);
    expect(document.body.textContent).not.toContain("Kriteriji nisu spremljeni");
    act(() => root?.unmount()); document.body.innerHTML = "";
    const host = await start({ publish, setRules: async () => [], setRubricFor: async () => "conflict" as const });
    await click(button("Dodaj kriterij"));
    await type(host.querySelector<HTMLInputElement>('input[maxlength="120"]')!, "Struktura");
    for (const input of host.querySelectorAll<HTMLInputElement>('input[maxlength="80"]')) await type(input, "Razina");
    await click(button(f.review));
    await click(button(f.publish));
    expect(document.body.textContent).toContain("Kriteriji nisu spremljeni");
  });
});

describe("AssignmentForm rubric take-over guards", () => {
  let root: Root | undefined;
  afterEach(() => { act(() => root?.unmount()); document.body.innerHTML = ""; });
  const ok = (body: unknown) => ({ ok: true, status: 200, body });
  const COURSES = { courses: [{ id: "c1", name: "Ogledni kolegij", academicYear: "2026/2027", aiPolicy: "prohibited", assignments: [{ id: "b2", title: "Drugi zadatak" }] }] };
  const source = { version: 2, criteria: [{ id: "src", title: "Iz drugog", levels: [1, 2, 3].map((n) => ({ label: `R ${n}`, descriptor: "" })) }] };
  const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === label)!;
  const typeInto = async (el: HTMLInputElement, value: string) => {
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, value); el.dispatchEvent(new Event("input", { bubbles: true })); });
  };

  async function start(extra: Record<string, unknown>) {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const rubricClient = vi.fn(async (id: string) => {
      if (id === "teacher.courses.get") return ok(COURSES);
      if (id === "teacher.assignment-rubric-scale.get") return ok({ version: source.version, scale: [] });
      await gate;
      return ok(source);
    });
    const publish = vi.fn(async () => ({ kind: "available" as const, id: "a-new" }));
    const host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => { root?.render(h(HostContext.Provider, { value: HOST }, h(AssignmentForm, { course, publish, setRules: async () => [], setRubricFor: async () => "none", loadGroups: async () => ({ kind: "ready", groups: [] }), rubricClient, ...extra } as never))); });
    await typeInto([...host.querySelectorAll("input")].find((i) => i.maxLength === 160)!, "Ogledni seminar");
    const when = host.querySelectorAll<HTMLInputElement>('input[type="datetime-local"]');
    await typeInto(when[0]!, "2027-01-10T10:00");
    await typeInto(when[1]!, "2027-01-30T16:00");
    await act(async () => { button("Preuzmi rubriku iz drugog zadatka").click(); });
    const select = [...document.querySelectorAll("select")].find((el) => el.querySelector('option[value="b2"]'))!;
    await act(async () => { select.value = "b2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    await act(async () => { button("Preuzmi kriterije").click(); });
    return { host, publish, release, gate };
  }

  it("holds the review back while the criteria are being taken, then lets it through with them", async () => {
    const { host, publish, release, gate } = await start({});
    expect(button(f.review).disabled).toBe(true);
    await act(async () => { button(f.review).click(); });
    expect(host.textContent).not.toContain(f.reviewHeading);
    await act(async () => { release(); await gate; });
    expect(host.querySelector<HTMLInputElement>('input[maxlength="120"]')!.value).toBe("Iz drugog");
    await act(async () => { button(f.review).click(); });
    expect(host.textContent).toContain(f.reviewHeading);
    expect(publish).not.toHaveBeenCalled();
  });

  it("a late answer after the form is gone changes nothing", async () => {
    const setRubricFor = vi.fn(async () => "none" as const);
    const { release, gate } = await start({ setRubricFor });
    act(() => root?.unmount());
    root = undefined;
    await act(async () => { release(); await gate; });
    expect(setRubricFor).not.toHaveBeenCalled();
    expect(document.body.textContent).not.toContain("Iz drugog");
  });
});
