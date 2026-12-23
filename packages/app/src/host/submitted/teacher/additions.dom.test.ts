// @vitest-environment jsdom
// What the teacher's reader has beyond the prototype: a commented paragraph since its version, the next work, the comment bank.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BankRead, CommentBankPort } from "../../teacher/comment-bank/model";
import { createReader } from "../reader";
import type { ReaderComment, ReaderData } from "../reader-model";
import type { Letter, Note, ReviewData } from "./review-data";
import { teacherReview, type Around, type TeacherReview } from "./teacher-parts";

const bad = '<img src=x onerror="alert(1)">';
const comment = (id: string, block: string, revision: number): ReaderComment => ({ id, resolved: false, body: "Komentar " + id, anchor: null, replies: [], origin: { block, revision } });
const version = (revision: number, text: Record<string, string> | null) => ({ revision, at: "2026-12-11T13:32:00Z", text: text && new Map(Object.entries(text)) });
const now = version(7, { a: "Vrt traje uz dogovor.", b: "Isti odlomak." });
const work = (old: ReaderData["versions"][number], comments: readonly ReaderComment[]): ReaderData => ({
  title: "Ogledni rad", workType: "Seminarski rad", student: "Ana Primjer", teacher: null, institution: null, receiptId: null, revision: 7,
  railLabel: "Nastavnički pregled", railTitle: "Moj pregled", versions: [old, now], chapters: [{ id: "h1", title: "1. Uvod", blocks: ["a", "b"] }], comments });
const OLD = version(3, { a: "Vrt traje dugo.", b: "Isti odlomak.", c: "Uklonjeni odlomak." });

let root: HTMLElement, reader: ReturnType<typeof createReader>, review: TeacherReview;
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const press = async (command: string, scope = "#popup") => { $(`${scope} [data-act="${command}"]`).click(); await settle(); };
const type = (id: string, text: string) => { const f = $("#" + id) as HTMLTextAreaElement; f.value = text; f.dispatchEvent(new Event("input", { bubbles: true })); };
const field = (id: string) => $("#" + id) as HTMLTextAreaElement;

async function open(data: ReaderData, around: Around = {}, read: string[] = []) {
  const readVersion = vi.fn();
  let letter: Letter = { draft: null, published: null };
  const server = {
    notes: async () => ({ ok: true, value: [] as Note[] }), readChapters: async () => ({ ok: true, value: new Set(read) }), letter: async () => ({ ok: true, value: letter }),
    saveLetter: async (text: string) => ({ ok: true, value: letter = { ...letter, draft: { text, rev: 1 } } }),
    publishLetter: async () => ({ ok: true, value: letter = { ...letter, published: { version: 1, text: letter.draft!.text, publishedAt: "2026-12-22T10:00:00Z" } } }),
  } as unknown as ReviewData;
  review = teacherReview(server, { readVersion, ...around });
  reader = createReader(root, root.firstElementChild as HTMLElement, data, {}, review.parts);
  await settle();
  return readVersion;
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event("close")); };
  document.body.innerHTML = "<div data-predani-rad><div data-predani-tijelo></div></div>";
  root = document.body.firstElementChild as HTMLElement;
});
afterEach(async () => { await review.close(); reader.destroy(); vi.unstubAllGlobals(); });

describe("a commented paragraph since the version of its comment", () => {
  const notes = () => [...document.querySelectorAll("#rail .fr-record")].map((r) => /(Promijenjeno|Uklonjeno|Bez promjene) od V\d+/.exec(r.textContent!)?.[0] ?? null);

  it("says what the texts show, and nothing where there is nothing to compare", async () => {
    // Changed, the same, gone, written on this version, older than every submission, a paragraph that version did not have.
    await open(work(OLD, [comment("1", "a", 5), comment("2", "b", 3), comment("3", "c", 3), comment("4", "a", 7), comment("5", "a", 2), comment("6", "x", 3)]));
    await press("panel:remarks", "#rail");
    expect(notes()).toEqual(["Promijenjeno od V3", "Bez promjene od V3", "Uklonjeno od V3", null, null, null]);
    await press("since:1", "#rail");
    expect($("#popup .fr-change p").innerHTML).toBe("Vrt traje <del>dugo.</del> <ins>uz dogovor.</ins>");
    await press("since:3", "#rail");
    expect($("#popup [data-act^='passage']")).toBeNull();
  });

  it("asks for the earlier text, then draws it as text", async () => {
    const data = work(version(3, null), [comment("1", "a", 3)]), readVersion = await open(data);
    await press("panel:remarks", "#rail");
    expect(readVersion).toHaveBeenCalledWith(3);
    expect(notes()).toEqual([null]);
    reader.update({ ...data, versions: [version(3, { a: bad }), now] });
    await press("since:1", "#rail");
    expect($("#popup img")).toBeNull();
    expect($("#popup del").textContent).toBe(bad);
  });
});

describe("signs beside changed paragraphs", () => {
  const signs = () => [...document.querySelectorAll("#material .fr-changed")].map((x) => x.getAttribute("aria-label"));
  it("marks what differs from the last submission, and can be put away", async () => {
    await open(work(OLD, []));
    expect(signs()).toEqual(["Promijenjeno od V3, Uvod"]);
    await press("changed:a", "#material");
    expect($("#popup ins").textContent).toBe("uz dogovor.");
    await press("signs", "#bar");
    expect(signs()).toEqual([]);
    expect($('#bar [data-act="signs"]').getAttribute("aria-pressed")).toBe("false");
  });
});

describe("going on", () => {
  const anchored = (id: string, block: string, quote: string): ReaderComment => {
    const start = now.text!.get(block)!.indexOf(quote);
    return { id, resolved: false, body: id, replies: [], anchor: { block, start, end: start + quote.length, quote } };
  };
  const two = (comments: readonly ReaderComment[]): ReaderData => ({ ...work(OLD, comments), chapters: [{ id: "h1", title: "1. Uvod", blocks: ["a"] }, { id: "h2", title: "2. Zaključak", blocks: ["b"] }] });
  const key = (shiftKey = false, target: HTMLElement = document.body) => target.dispatchEvent(new KeyboardEvent("keydown", { key: shiftKey ? "K" : "k", shiftKey, bubbles: true, cancelable: true }));
  const hit = () => $("#material .fr-hit")?.textContent;

  it("moves between open comments in the order of the text", async () => {
    Element.prototype.scrollIntoView = () => {}; vi.stubGlobal("CSS", { escape: (s: string) => s });
    await open(two([anchored("2", "a", "dogovor"), anchored("1", "a", "Vrt"), { ...anchored("3", "a", "traje"), resolved: true }]));
    key(); expect(hit()).toBe("Vrt");
    key(); expect(hit()).toBe("dogovor");
    key(); expect(hit()).toBe("Vrt");
    key(true); expect(hit()).toBe("dogovor");
    expect($("#notice").textContent).toBe("Komentar 2 od 2");
    await press("note:a", "#material"); key(false, field("entry"));
    expect(($("#popup") as HTMLDialogElement).open).toBe(true);
  });

  it("offers the chapter after the last one read", async () => {
    await open(two([]), {}, ["h1"]);
    expect($("#return-spot").textContent).toContain("Nastavi: Zaključak");
    expect($("#rail .fr-progress").textContent).toContain("Nastavi: Zaključak");
  });
  it.each([[[]], [["h1", "h2"]]])("offers nothing when %j is read", async (read) => {
    await open(two([]), {}, read);
    expect($("#return-spot").textContent).toBe("");
    expect($("#rail .fr-progress").textContent).not.toContain("Nastavi");
  });
});

describe("after the review is concluded", () => {
  const conclude = async (nextHref: string | null) => {
    await open(work(OLD, []), { nextHref });
    await press("review", "#mast"); type("reflection", "Dobar rad."); await press("check"); await press("finish");
  };
  it("offers the next work", async () => {
    await conclude("/aplikacija/nastavnik/rad/2?prikaz=predano");
    expect($("#popup .fr-dfoot a").getAttribute("href")).toBe("/aplikacija/nastavnik/rad/2?prikaz=predano");
    expect($("#popup .fr-dfoot a").textContent!.trim()).toBe("Sljedeći rad");
  });
  it("ends with the last one", async () => {
    await conclude(null);
    expect($("#popup h2").textContent).toBe("Pregled zaključen");
    expect($("#popup .fr-dfoot a")).toBeNull();
  });
});

describe("the comment bank while writing", () => {
  const entry = { id: "e1", kind: "must", title: "Obavezno", label: "Izvor", category: null, body: "Dodaj izvor." } as const;
  const bankOf = (...answers: BankRead[]) => ({ read: vi.fn(async () => answers.length > 1 ? answers.shift()! : answers[0]!), used: vi.fn(async () => {}) });
  const start = (bank: ReturnType<typeof bankOf>) => open(work(OLD, []), { bank: bank as unknown as CommentBankPort });

  it("adds a saved comment to a note without losing what was written", async () => {
    const bank = bankOf({ kind: "ready", entries: [entry, { ...entry, id: "e2", label: null, body: bad }] });
    await start(bank);
    await press("note:a", "#material"); type("entry", "Lijepo.");
    await press("phrases");
    expect($("#popup img")).toBeNull();
    type("phrase", "izvor");
    expect(document.querySelectorAll("#popup .fr-pick")).toHaveLength(1);
    await press("phrase:e1");
    expect(field("entry").value).toBe("Lijepo.\n\nDodaj izvor.");
    expect(bank.used).toHaveBeenCalledWith("e1");
  });

  it("goes back on Esc with the text as it was", async () => {
    await start(bankOf({ kind: "ready", entries: [] }));
    await press("note:a", "#material"); type("entry", "Lijepo."); await press("phrases");
    const esc = new Event("cancel", { cancelable: true });
    $("#popup").dispatchEvent(esc);
    expect(esc.defaultPrevented).toBe(true);
    expect(field("entry").value).toBe("Lijepo.");
  });

  it("fills the message to the student, and can read the bank again", async () => {
    await start(bankOf({ kind: "unavailable" }, { kind: "ready", entries: [entry] }));
    await press("review", "#mast"); await press("phrases");
    await press("phrasesAgain"); await press("phrase:e1");
    expect(field("reflection").value).toBe("Dodaj izvor.");
  });
});
