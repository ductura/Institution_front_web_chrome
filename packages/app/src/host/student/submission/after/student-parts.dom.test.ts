// @vitest-environment jsdom
// The student's parts of the submitted work's screen, run inside the shared frame.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createReader, type Reader } from "../../../submitted/reader";
import type { ReaderData } from "../../../submitted/reader-model";
import { studentParts, type StudentScreen } from "./student-parts";

const EVIL = `"'><img src=x onerror=alert(1)><b>x</b>`;
const data = (s: string): ReaderData => ({
  title: s, workType: s, student: s, teacher: s, institution: s, receiptId: s, revision: 3, railLabel: "Pregled predanog rada", railTitle: "Moj rad",
  versions: [2, 3].map((revision) => ({ revision, at: "2026-12-11T13:32:00Z", text: new Map([["p1", s]]) })),
  chapters: [{ title: s, blocks: ["p1"] }],
  comments: [{ id: "t-1", resolved: false, body: s, anchor: { block: "p1", start: 0, end: s.length, quote: s }, replies: [{ who: s, text: s }] }],
});
const screenOf = (s: string, more: Partial<StudentScreen> = {}): StudentScreen => ({
  state: "ceka", published: null, about: s, submittedAt: s, conclusion: null, replayHref: null,
  tasks: [{ id: "z1", text: s, anchor: { block: "p1", start: 0, end: s.length, quote: s } }, { id: "z2", text: s, anchor: null }],
  unread: { text: false, standing: false, published: false, history: false, comments: false, tasks: false }, ...more,
});

let root: HTMLElement, body: HTMLElement;
let reader: Reader | undefined;
const act = { reply: vi.fn(), refresh: vi.fn(), saveConclusion: vi.fn(), openEditor: vi.fn(), openMore: vi.fn(), openPublished: vi.fn(), replayOf: vi.fn(), worksHref: "/radovi" };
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
  act.replayOf.mockReturnValue(null);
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

  it("offers the replay beside a comment that has a place, and only when there is one to open", () => {
    start(screenOf("Tekst"));
    press("panel:remarks");
    expect(body.querySelector("[data-kom] a")).toBeNull();
    expect(act.replayOf).toHaveBeenCalledWith("t-1", "p1");
    act.replayOf.mockReturnValue('/r?odlomak=p1&nit="><img src=x>');
    press("at:p1");
    expect($("dialog [data-kom] a").textContent).toBe("Reprodukcija");
    expect($("dialog [data-kom] a").getAttribute("href")).toBe('/r?odlomak=p1&nit="><img src=x>');
    expect(body.querySelector('img[src="x"]')).toBeNull();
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

  it("marks a comment at each of its passages and keeps the window on the one it was opened from", async () => {
    const at = (block: string, quote: string) => ({ block, start: 0, end: quote.length, quote });
    const work: ReaderData = {
      ...data("Tekst"),
      versions: [{ revision: 3, at: "2026-12-11T13:32:00Z", text: new Map([["p1", "Prvi"], ["p2", "Drugi"], ["p3", "Treći"]]) }],
      chapters: [{ title: "1. Uvod", blocks: ["p1"] }, { title: "2. Metoda", blocks: ["p2", "p3"] }],
      comments: [{ id: "t-1", resolved: false, body: "Uskladi", anchor: at("p1", "Prvi"), also: [at("p3", "Treći"), at("p2", "Nema toga")], replies: [] }],
    };
    reader = createReader(root, body, work, {}, studentParts({ screen: () => screenOf("Tekst"), ...act }));
    expect([...body.querySelectorAll(".fr-pin")].map((x) => x.getAttribute("aria-label"))).toEqual(["Komentari, Uvod, odlomak 1", "Komentari, Metoda, odlomak 3"]);
    press("at:p3");
    press("odgovori:t-1");
    type("Uskladila sam.");
    press("salji:t-1");
    await vi.waitFor(() => expect($("#notice").textContent).toBe("Odgovor je poslan."));
    expect($("#popup h2").textContent).toBe("Metoda, komentari");
  });

  it.each(["ceka", "osvrt", "dorada"] as const)("puts a published grade before the state %s, and shows it as text", (state) => {
    start(screenOf(EVIL, { state, published: { title: "Ocjena je objavljena", text: EVIL, leads: true } }), EVIL);
    expect($("#rail .fr-proof h2").textContent).toBe("Ocjena je objavljena");
    // Narrow screens have only this line above the text, so it carries the grade and not the time of submission.
    expect([$(".st-vrh b").textContent, $(".st-vrh span").textContent]).toEqual(["Ocjena je objavljena", EVIL]);
    expect($(".fr-mainact").textContent).toBe("Pročitaj obrazloženje");
    expect(body.innerHTML).not.toMatch(/<img src="?x|<b>x/);
    $(".fr-mainact").click();
    expect(act.openPublished).toHaveBeenCalledOnce();
  });

  it("keeps a grade older than the rework below it, still one press away", () => {
    start(screenOf("Tekst", { state: "dorada", published: { title: "Ocjena je objavljena", text: "Radna ocjena: dobar (3).", leads: false } }));
    expect($("#rail .fr-proof h2").textContent).toBe("Zatražena je dorada");
    expect($(".fr-mainact").textContent).toBe("Nastavi pisati");
    expect($("#rail").textContent).toContain("Radna ocjena: dobar (3).");
    press("objavljeno");
    expect(act.openPublished).toHaveBeenCalledOnce();
  });

  it("says that something could not be read instead of showing none", () => {
    start(screenOf("Tekst", { state: "dorada", tasks: [], unread: { text: false, standing: true, published: false, history: false, comments: true, tasks: true } }));
    expect($(".fr-sidebody").textContent).toContain("Popis za doradu trenutačno nije moguće učitati");
    press("panel:remarks");
    expect($(".fr-sidebody").textContent).toContain("Komentare trenutačno nije moguće učitati");
    press("osvjezi");
    expect(act.refresh).toHaveBeenCalled();
  });

  it("offers another read when only the earlier submissions could not be read", () => {
    start(screenOf("Tekst", { unread: { text: false, standing: false, published: false, history: true, comments: false, tasks: false } }));
    press("osvjezi");
    expect(act.refresh).toHaveBeenCalledOnce();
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
