// @vitest-environment jsdom
// ED-NOV-02: "Podaci za repozitorij" as the student meets it. The server's own vectors, invented data.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import vectors from "../../../../../../src/client/migration-contract-vectors.generated.json" with { type: "json" };
import { stubCall, type LooseReply } from "../../shared/api-call-stub";
import { registeredSections } from "../sections";
import { detailsHr as t } from "./messages.hr";
import { countsOf, detailsOf, draftOf, problemsOf, ruleTexts, sameDetails } from "./model";
import { readDetails, type Call, type Kept, type Rule } from "./read";
import { RepositoryDetailsView, section } from "./section";

const scope = vi.hoisted(() => ({ value: "a".repeat(64) as string | null }));
vi.mock("../../shell-session", async (original) => ({ ...(await original<object>()), shellScope: () => scope.value }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const bodyOf = (name: string) =>
  (vectors as { route: string; name: string; response: { body: unknown } }[]).find((v) => v.route === "work.repository-details.get" && v.name === name)!.response.body as Kept;
const NOTHING = bodyOf("nothing-saved");
const SAVED = bodyOf("saved");
const ok = (body: unknown): LooseReply => ({ ok: true, status: 200, body });
const no = (status: number, code = "x"): LooseReply => ({ ok: false, status, code });
const LOST = new Error("lost");
type Sent = { expectedVersion: number } & Kept["details"];

describe("the fields and the record", () => {
  it("gives the record back as it was read", () => {
    for (const { details, required } of [SAVED, NOTHING, bodyOf("no-rules")]) expect(sameDetails(detailsOf(draftOf(details, required)), details)).toBe(true);
  });
  it("leaves out what is empty and what cannot be seen", () => {
    const draft = { ...draftOf(NOTHING.details, []), funding: " \u202e \r\n" };
    const rows = draft.rows.map((row) => (row.language === "hr" ? { ...row, title: "Ogledni\nnaslov ", abstract: "Prvi\u200e red\u000bdrugi", keywords: "voda, ;voda\n rijeka " } : row));
    expect(detailsOf({ ...draft, rows })).toEqual({
      language: null, titles: [{ language: "hr", text: "Ogledni naslov" }], abstracts: [{ language: "hr", text: "Prvi red\ndrugi" }],
      keywords: [{ language: "hr", words: ["voda", "rijeka"] }], funding: null, statement: null, access: null,
    });
  });
  it("finds what the server would refuse, by field", () => {
    const draft = draftOf(NOTHING.details, []);
    const rows = [{ language: "hr", title: "š".repeat(513), abstract: "a".repeat(5001), keywords: Array.from({ length: 21 }, (_, i) => `r${i}`).join() }, { language: "en", title: "", abstract: "", keywords: "k".repeat(101) }];
    expect([...problemsOf({ ...draft, rows, kind: "open", funding: "f".repeat(1001), statement: "s".repeat(2001) })]).toEqual([
      ["title:hr", "title"], ["abstract:hr", "abstract"], ["keywords:hr", "words"], ["keywords:en", "word"], ["funding", "funding"], ["statement", "statement"], ["licence", "licence"],
    ]);
    expect([...problemsOf({ ...draft, kind: "embargo" }).keys()]).toEqual(["until"]);
    expect(problemsOf({ ...draft, kind: "embargo", until: "2020-01-01" }).size).toBe(0);
  });
  it("a rule without a language stands beside the language of the work, or beside all while none is chosen", () => {
    const rule: Rule = { field: "abstracts", languages: [], min: 2, max: null, unit: "words", recommended: false, text: "x", source: { title: "y", locator: null } };
    const row = (language: string) => ({ language, title: "", abstract: "jedna", keywords: "" });
    expect(countsOf("abstracts", row("hr"), "hr", [rule])).toEqual([{ unit: "words", count: 1, rule, outside: true }]);
    expect(countsOf("abstracts", row("en"), "hr", [rule])[0]).toMatchObject({ rule: null, outside: false });
    expect(countsOf("abstracts", row("en"), "", [rule])[0]).toMatchObject({ rule, outside: true });
    expect(ruleTexts([rule, { ...rule, unit: "characters" }])).toHaveLength(1);
  });
  it("never offers more languages than a field can take", () => {
    const titles = ["de", "fr", "it", "es", "pt"].map((language) => ({ language, text: "x" }));
    expect(draftOf({ ...NOTHING.details, titles }, NOTHING.required).rows.map((row) => row.language)).toEqual(["de", "fr", "it", "es", "pt"]);
  });
});

describe("reading", () => {
  const read = (answer: LooseReply) => readDetails(stubCall<Call>(async () => answer), "d");
  it("an older server or another's work hides the section; a failure and an unreadable answer are said", async () => {
    expect((await read(no(404))).kind).toBe("notFound");
    for (const answer of [no(503), no(401), ok({ version: 1 })]) expect((await read(answer)).kind).toBe("unavailable");
    expect(await read(ok(SAVED))).toEqual({ kind: "ready", value: SAVED });
  });
  it("is in the panel, and asks nothing for the mentor", async () => {
    expect(registeredSections.some((one) => one.id === section.id)).toBe(true);
    const network = vi.spyOn(globalThis, "fetch");
    expect(await section.read("d", "mentor")).toEqual({ kind: "notFound" });
    expect(network).not.toHaveBeenCalled();
  });
});

describe("the form", () => {
  let root: Root;
  let host: HTMLElement;
  let doc = 0;
  const unmount = () => { act(() => root.unmount()); host.remove(); };
  afterEach(() => { unmount(); localStorage.clear(); scope.value = "a".repeat(64); });
  const settle = () => act(async () => { for (let i = 0; i < 4; i += 1) await new Promise((r) => setTimeout(r, 0)); });
  const mount = async (value: Kept, puts: (LooseReply | Error | Promise<LooseReply>)[] = [], gets: LooseReply[] = [], documentId = `d${doc += 1}`) => {
    const sent: Sent[] = [];
    const call = stubCall<Call>(async (route, input) => {
      if ((route as string) === "work.repository-details.get") return gets.shift()!;
      sent.push(input.body as never);
      const answer = puts.shift()!;
      if (answer instanceof Error) throw answer;
      return answer;
    });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root.render(createElement(RepositoryDetailsView, { documentId, role: "student", value, reload: () => undefined, call })));
    return { sent, documentId };
  };
  type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
  const field = <T extends Field = HTMLTextAreaElement>(label: string) => [...host.querySelectorAll("label")].find((one) => one.textContent === label)!.control as T;
  const write = (label: string, text: string) => act(async () => {
    const at = field(label);
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(at), "value")!.set!.call(at, text);
    at.dispatchEvent(new Event(at instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
  const button = (text: string) => [...host.querySelectorAll("button")].find((one) => one.textContent === text)!;
  const press = async (text: string = t.save) => { await act(async () => button(text).click()); await settle(); };
  const notice = () => host.querySelector('[role="status"]')?.textContent ?? "";
  const state = () => host.querySelector('[data-testid="repository-details-state"]')!.textContent;
  const leaves = () => !window.dispatchEvent(new Event("beforeunload", { cancelable: true }));
  const TITLE = "Naslov (hrvatski)";

  it("is closed until it is needed and says where the rules come from", async () => {
    await mount(NOTHING);
    expect(host.querySelector("details")!.open).toBe(false);
    expect(state()).toBe(t.empty);
    for (const rule of NOTHING.required) expect(host.textContent).toContain(rule.text);
    expect(host.textContent).toContain(NOTHING.required[0]!.source.title);
    const labels = [...host.querySelectorAll("label")].map((one) => one.textContent);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("counts beside the field, and a text outside the rule is saved all the same", async () => {
    const answer = { ...NOTHING, version: 1, details: { ...NOTHING.details, abstracts: [{ language: "hr", text: "Ogledni sažetak" }] } };
    const { sent } = await mount(NOTHING, [ok(answer)]);
    await write("Sažetak (hrvatski)", "Ogledni sažetak");
    expect(host.textContent).toContain("Riječi: 2. Pravilo: od 150 do 300. Broj je izvan te granice.");
    expect(state()).toBe(t.unsaved);
    await press();
    expect(sent).toEqual([{ expectedVersion: 0, ...answer.details }]);
    expect(notice()).toBe(t.notes.saved);
    expect(state()).toBe(t.saved);
  });

  it("two clicks send one request, and nothing is sent without a change", async () => {
    const { sent } = await mount(SAVED, [ok({ ...SAVED, version: 4, details: { ...SAVED.details, funding: "Ogledna zaklada" } })]);
    await press();
    expect(notice()).toBe(t.notes.unchanged);
    await write(t.funding, "Ogledna zaklada");
    await act(async () => { button(t.save).click(); button(t.save).click(); });
    await settle();
    expect(sent.map((one) => one.expectedVersion)).toEqual([SAVED.version]);
  });

  it("stops what the server would refuse and goes to the field", async () => {
    const { sent } = await mount(NOTHING);
    await write(t.access, "open");
    await press();
    expect(sent).toEqual([]);
    expect(host.textContent).toContain(t.problems.licence);
    expect(document.activeElement).toBe(field(t.licence));
  });

  it("adds a language only on the button", async () => {
    await mount(NOTHING);
    await write(t.addLanguage, "de");
    expect(host.textContent).not.toContain("Naslov (njemački)");
    await press(t.add);
    expect(field("Naslov (njemački)")).toBeTruthy();
  });

  it("a newer record is not replaced before the student knows; the input stays", async () => {
    const newer = { ...SAVED, version: 7 };
    const { sent } = await mount(SAVED, [no(409, "conflict"), no(503)], [ok(newer), ok(newer)]);
    await write(TITLE, "Moj naslov");
    await press();
    expect(notice()).toContain(t.notes.conflict);
    expect(field(TITLE).value).toBe("Moj naslov");
    await press();
    expect(sent.map((one) => one.expectedVersion)).toEqual([SAVED.version, 7]);
    expect(notice()).toBe(t.notes.unknown);
  });

  it("the newer record can be taken instead", async () => {
    const titles = [{ language: "hr", text: "Naslov s drugog uređaja" }];
    await mount(SAVED, [no(409, "conflict")], [ok({ ...SAVED, version: 7, details: { ...SAVED.details, titles } })]);
    await write(TITLE, "Moj naslov");
    await press();
    await press(t.takeSaved);
    expect(field(TITLE).value).toBe("Naslov s drugog uređaja");
    expect(state()).toBe(t.saved);
  });

  it("a lost answer is checked against the record", async () => {
    const statement = "Ogledna izjava";
    await mount(SAVED, [LOST, LOST], [ok({ ...SAVED, version: 4, details: { ...SAVED.details, statement } }), no(503)]);
    await write(t.statement, statement);
    await press();
    expect(notice()).toBe(t.notes.saved);
    await write(t.statement, "Druga izjava");
    await press();
    expect(notice()).toBe(t.notes.unknown);
    expect(field(t.statement).value).toBe("Druga izjava");
  });

  it.each([[404, "missing"], [422, "refused"], [429, "refused"]] as const)("says why %i refused it and keeps the text", async (status, key) => {
    await mount(SAVED, [no(status)]);
    await write(TITLE, "Moj naslov");
    await press();
    expect(notice()).toBe(t.notes[key]);
    expect(field(TITLE).value).toBe("Moj naslov");
  });

  it("an expired sign-in keeps only the changed texts, once, for this person", async () => {
    await mount(SAVED, [no(401), no(401)]);
    await write(TITLE, "Moj naslov");
    await press();
    await press();
    expect(notice()).toContain(t.notes.expiredKept);
    expect(host.querySelector("a")!.getAttribute("href")).toContain("return");
    const copies = Object.entries(localStorage).filter(([key]) => key.includes(scope.value!));
    expect(copies.map(([, copy]) => (JSON.parse(copy as string) as { fields: unknown }).fields)).toEqual([[{ label: TITLE, text: "Moj naslov", fill: true }]]);
  });

  it("does not promise a copy it could not make, or one without a text", async () => {
    scope.value = null;
    await mount(SAVED, [no(401), no(401)]);
    await write(t.language, "de");
    await press();
    expect(notice()).toContain(t.notes.expired);
    await write(TITLE, "Moj naslov");
    await press();
    expect(notice()).toContain(t.notes.expiredLost);
  });

  it("what is typed outlives the closed card, and leaving the page asks first", async () => {
    scope.value = "c".repeat(64);
    const { documentId } = await mount(SAVED);
    expect(leaves()).toBe(false);
    await write(TITLE, "Moj naslov");
    expect(leaves()).toBe(true);
    unmount();
    expect(leaves()).toBe(true);
    const { sent } = await mount({ ...SAVED, version: 9 }, [no(503)], [no(503)], documentId);
    expect(host.querySelector("details")!.open).toBe(true);
    expect(field(TITLE).value).toBe("Moj naslov");
    await press();
    expect(sent[0]!.expectedVersion).toBe(SAVED.version);
    unmount();
    scope.value = "b".repeat(64);
    await mount(SAVED, [], [], documentId);
    expect(field(TITLE).value).not.toBe("Moj naslov");
    expect(leaves()).toBe(false);
  });

  it("without a known person the open panel asks before the page is left", async () => {
    scope.value = null;
    await mount(SAVED);
    await write(TITLE, "Moj naslov");
    expect(leaves()).toBe(true);
  });

  it("a text put back as it was no longer waits", async () => {
    scope.value = "d".repeat(64);
    const { documentId } = await mount(SAVED);
    const before = field(TITLE).value;
    await write(TITLE, "Moj naslov");
    await write(TITLE, before);
    expect(leaves()).toBe(false);
    unmount();
    const titles = [{ language: "hr", text: "Naslov s drugog uređaja" }];
    await mount({ ...SAVED, version: 7, details: { ...SAVED.details, titles } }, [], [], documentId);
    expect(field(TITLE).value).toBe("Naslov s drugog uređaja");
  });

  /** A save whose answer comes only when it is let go, so the panel can be closed meanwhile. */
  const held = () => {
    let go!: (answer: LooseReply) => void;
    return { answer: new Promise<LooseReply>((done) => { go = done; }), go: async (answer: LooseReply) => { go(answer); await settle(); } };
  };
  const newer: Kept = { ...SAVED, version: 7, details: { ...SAVED.details, titles: [{ language: "hr", text: "Naslov s drugog uređaja" }] } };

  it("a conflict answered after the panel was closed is said when it is opened again, before the next save", async () => {
    const save = held();
    const { documentId } = await mount(SAVED, [save.answer], [ok(newer)]);
    await write(TITLE, "Moj naslov");
    await press();
    unmount();
    await save.go(no(409, "conflict"));
    const { sent } = await mount(newer, [], [], documentId);
    expect(notice()).toContain(t.notes.conflict);
    expect(field(TITLE).value).toBe("Moj naslov");
    expect(sent).toEqual([]);
    await press(t.takeSaved);
    expect(field(TITLE).value).toBe("Naslov s drugog uređaja");
  });

  it.each([["a conflict", no(409, "conflict"), newer], ["a saved record", ok({ ...SAVED, version: 4 }), SAVED]] as const)(
    "%s answered after the panel was opened again leaves the newer text alone", async (_, late, read) => {
      const save = held();
      const { documentId } = await mount(SAVED, [save.answer], [ok(read)]);
      await write(TITLE, "Moj naslov");
      await press();
      unmount();
      await mount(SAVED, [], [], documentId);
      await write(TITLE, "Noviji naslov");
      await save.go(late);
      unmount();
      const { sent } = await mount(newer, [no(503)], [no(503)], documentId);
      expect(field(TITLE).value).toBe("Noviji naslov");
      await press();
      expect(sent[0]!.expectedVersion).toBe(SAVED.version);
    });
});
