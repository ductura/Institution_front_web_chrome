// @vitest-environment jsdom
// The student's parts of the submitted work's screen, run inside the shared frame.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createReader, type Reader } from "../../../submitted/reader";
import type { ReaderData } from "../../../submitted/reader-model";
import literature from "../../../editor/bibliography/student/SheetLiterature.module.css";
import { chaptersOf } from "./data";
import { engineSheet, LITERATURE } from "./engine-sheet";
import { studentParts, type StudentScreen } from "./student-parts";

const EVIL = `"'><img src=x onerror=alert(1)><b>x</b>`;
const data = (s: string): ReaderData => ({
  title: s, workType: s, student: s, teacher: s, institution: s, receiptId: s, revision: 3, railLabel: "Pregled predanog rada", railTitle: "Moj rad",
  versions: [2, 3].map((revision) => ({ revision, at: "2026-12-11T13:32:00Z", text: new Map([["p1", s]]) })),
  chapters: [{ title: s, blocks: ["p1"] }],
  comments: [{ id: "t-1", resolved: false, body: s, anchor: { block: "p1", start: 0, end: s.length, quote: s }, replies: [{ who: s, text: s }] }],
});
const screenOf = (s: string, more: Partial<StudentScreen> = {}): StudentScreen => ({
  state: "ceka", about: s, submittedAt: s, conclusion: null, replayHref: null,
  tasks: [{ id: "z1", text: s, anchor: { block: "p1", start: 0, end: s.length, quote: s } }, { id: "z2", text: s, anchor: null }],
  unread: { text: false, standing: false, comments: false, tasks: false }, ...more,
});

let root: HTMLElement, body: HTMLElement;
let reader: Reader | undefined;
const act = { reply: vi.fn(), refresh: vi.fn(), saveConclusion: vi.fn(), openEditor: vi.fn(), openMore: vi.fn(), worksHref: "/radovi" };
const start = (screen: StudentScreen, text = "Tekst") => { reader = createReader(root, body, data(text), {}, studentParts({ screen: () => screen, ...act })); };
const $ = <T extends HTMLElement>(q: string) => body.querySelector<T>(q)!;
const press = (command: string) => $(`[data-act="${command}"]`).click();
const type = (text: string) => {
  const field = $<HTMLTextAreaElement>("[data-odgovor]");
  field.value = text;
  field.dispatchEvent(new Event("input", { bubbles: true }));
};

beforeEach(() => {
  vi.resetAllMocks();
  act.reply.mockResolvedValue(null);
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event("close")); };
  root = document.body.appendChild(document.createElement("div"));
  body = root.appendChild(document.createElement("div"));
});
afterEach(() => { reader?.destroy(); reader = undefined; root.remove(); vi.unstubAllGlobals(); });

describe("the student's submitted work", () => {
  it.each([
    ["ceka", "Rad je predan", "Potvrda predaje", ["Sadržaj", "Komentari1"]],
    ["osvrt", "Osvrt je stigao", "Pročitaj osvrt", ["Sadržaj", "Komentari1", "Osvrt"]],
    ["dorada", "Zatražena je dorada", "Nastavi pisati", ["Sadržaj", "Komentari1", "Za doradu2"]],
  ] as const)("in the state %s has the prototype's title, action and tabs", (state, title, action, tabs) => {
    start(screenOf("Tekst", { state, conclusion: state === "osvrt" ? { body: "Dobro.\nDalje.", at: "18. prosinca 2026." } : null }));
    expect($("#rail .fr-proof h2").textContent).toBe(title);
    expect($(".st-vrh b").textContent).toBe(title);
    expect($(".fr-mainact").textContent).toBe(action);
    expect([...body.querySelectorAll(".fr-side-tabs button")].map((b) => b.textContent)).toEqual(tabs);
    if (state === "osvrt") expect($(".fr-letter").innerHTML).toBe("Dobro.<br>Dalje.");
    if (state === "dorada") expect([...body.querySelectorAll(".st-stavka")].map((x) => x.tagName)).toEqual(["BUTTON", "DIV"]);
  });

  it.each(["ceka", "osvrt", "dorada"] as const)("shows every value as text in the state %s", (state) => {
    start(screenOf(EVIL, { state, replayHref: `/r?x=${EVIL}`, conclusion: { body: EVIL, at: EVIL } }), EVIL);
    for (const command of ["panel:contents", "panel:remarks", "odgovori:t-1", "menu", "exports", "at:p1", ...(state === "osvrt" ? ["panel:letter"] : state === "dorada" ? ["panel:fixes", "nastavi"] : [])]) {
      press(command);
      if (command.startsWith("odgovori")) type(EVIL);
      expect(body.innerHTML, command).not.toMatch(/<img src="?x|<b>x/);
      expect([...body.querySelectorAll("*")].some((n) => n.getAttributeNames().some((name) => name.startsWith("on"))), command).toBe(false);
    }
  });

  it("sends a reply once and keeps the text when it was refused", async () => {
    start(screenOf("Tekst"));
    press("panel:remarks");
    press("odgovori:t-1");
    expect($<HTMLButtonElement>('[data-act="salji:t-1"]').disabled).toBe(true);
    act.reply.mockResolvedValueOnce("Nije potvrđeno");
    type(" Dodano. ");
    press("salji:t-1");
    press("salji:t-1");
    await vi.waitFor(() => expect($("#notice").textContent).toBe("Nije potvrđeno"));
    expect(act.reply.mock.calls).toEqual([["t-1", "Dodano."]]);
    expect($<HTMLTextAreaElement>("[data-odgovor]").value).toBe(" Dodano. ");
    press("salji:t-1");
    await vi.waitFor(() => expect(body.querySelector("[data-odgovor]")).toBeNull());
  });

  it("says that something could not be read instead of showing none", () => {
    start(screenOf("Tekst", { state: "dorada", tasks: [], unread: { text: false, standing: true, comments: true, tasks: true } }));
    expect($(".fr-sidebody").textContent).toContain("Popis za doradu trenutačno nije moguće učitati");
    press("panel:remarks");
    expect($(".fr-sidebody").textContent).toContain("Komentare trenutačno nije moguće učitati");
    press("osvjezi");
    expect(act.refresh).toHaveBeenCalled();
  });

  it("leads to the rest of the submission and out of the work from the menu", () => {
    start(screenOf("Tekst"));
    press("menu");
    expect($<HTMLAnchorElement>('a[href="/radovi"]').textContent).toContain("Moji radovi");
    press("more");
    expect(act.openMore).toHaveBeenCalledOnce();
    expect($<HTMLDialogElement>("#popup").open).toBe(false);
  });

  it("asks before it opens the editor", () => {
    start(screenOf("Tekst", { state: "dorada" }));
    press("nastavi");
    expect(act.openEditor).not.toHaveBeenCalled();
    press("editor");
    expect(act.openEditor).toHaveBeenCalledOnce();
  });
});

describe("the text of our engine on the copied paper", () => {
  it("keeps tables, pictures and the literature, and a place for each cell", () => {
    const source = document.createElement("div");
    source.innerHTML = `<div data-submitted-work=""><div data-submitted-editor=""><div class="ProseMirror" contenteditable="false"><p data-node-id="a">Jedan <em>dva</em></p>
<table><tbody><tr><td><p data-node-id="c1">x</p></td><td><p data-node-id="c2">y</p></td></tr></tbody></table><figure><img alt="Slika"></figure></div></div><section id="lit"><p>Izvor</p></section></div>`;
    const sheet = engineSheet(source)!;
    expect(sheet.order).toEqual(["a", "c1", "c2", "dio-2", "uz-rad-0"]);
    const drawn = sheet.order.map((id) => { const p = document.createElement("p"); sheet.fill(p, id); return p; });
    expect(drawn[0]!.innerHTML).toBe("Jedan <em>dva</em>");
    expect(drawn[1]!.querySelectorAll("td")).toHaveLength(2);
    expect(drawn[2]!.hidden).toBe(true);
    expect(drawn[3]!.querySelector("img")!.alt).toBe("Slika");
    expect(drawn[4]!.textContent).toBe("Izvor");
    expect(drawn[4]!.querySelector("[id]")).toBeNull();
  });

  it("gives the derived list of literature its own chapter, and leaves it out when nothing is cited", () => {
    const list = (entry: string) => {
      const source = document.createElement("div");
      source.innerHTML = `<div data-submitted-editor=""><div class="ProseMirror"><p data-node-id="a">Tekst</p></div></div>
<section data-sheet-bibliography=""><h2>Literatura</h2>${entry}<p class="${literature.note}">Popis se slaže sam.</p></section>`;
      return engineSheet(source)!;
    };
    const sheet = list("<p>Horvat, A. (2020). Vrtovi.</p>");
    expect(chaptersOf([], sheet.order)).toEqual([{ title: "", blocks: ["a"] }, { title: "Literatura", blocks: [LITERATURE] }]);
    const p = document.createElement("p");
    sheet.fill(p, LITERATURE);
    expect(p.textContent).toContain("Horvat, A. (2020). Vrtovi.");
    expect(p.querySelector("h2")).toBeNull();
    expect(list("").order).toEqual(["a"]);
  });
});
