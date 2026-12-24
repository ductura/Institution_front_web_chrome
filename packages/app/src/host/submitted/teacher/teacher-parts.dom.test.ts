// @vitest-environment jsdom
// The teacher's half of the prototype (docs/uzori/predani-rad/reader.js), over a fake of the server's routes.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createReader } from "../reader";
import type { ReaderData } from "../reader-model";
import type { Answer, Letter, Note, ReviewData } from "./review-data";
import { teacherReview, type TeacherReview } from "./teacher-parts";

const bad = '<img src=x onerror="alert(1)">';
const work: ReaderData = {
  title: "Ogledni rad", workType: "Seminarski rad", student: "Ana Primjer", teacher: "Ivo Ogledni", institution: null, receiptId: null, revision: 3,
  railLabel: "Nastavnički pregled", railTitle: "Moj pregled",
  versions: [{ revision: 3, at: "2026-12-11T13:32:00Z", text: new Map([["a", "Prvi odlomak rada."], ["b", "Drugi odlomak."]]) }],
  chapters: [{ id: "h1", title: "1. Uvod", blocks: ["a"] }, { id: "h2", title: "2. Zaključak", blocks: ["b"] }], comments: [],
};
const note = (id: string, type: Note["type"], text: string, more: Partial<Note> = {}): Note => ({
  id, type, shared: false, text, rev: 1,
  anchor: { nodeId: "a" as Note["anchor"]["nodeId"], quote: "odlomak", prefix: "Prvi ", suffix: " rada.", startHint: 5, endHint: 12 }, ...more });
const ok = <T,>(value: T): Answer<T> => ({ ok: true, value });
const refused = (fault: "conflict" | "unavailable") => ({ ok: false, fault }) as const;

let root: HTMLElement, reader: ReturnType<typeof createReader>, review: TeacherReview, letter: Letter;
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const actOn = (command: string, scope = "body") => $(`${scope} [data-act="${command}"]`);
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const press = async (command: string, scope?: string) => { const b = actOn(command, scope); b.focus(); b.click(); await settle(); };
const type = (id: string, text: string) => { const f = $("#" + id) as HTMLTextAreaElement; f.value = text; f.dispatchEvent(new Event("input", { bubbles: true })); };

async function open(more: Partial<ReviewData> = {}, notes: Note[] = []) {
  letter = { draft: null, published: null };
  const base = {
    notes: vi.fn(async () => ok(notes)),
    addNote: vi.fn(async (t: Note["type"], anchor: Note["anchor"], text: string) => ok(note("nova", t, text, { anchor }))),
    changeNote: vi.fn(async (n: Note, c: { type: Note["type"]; text: string }) => ok({ ...n, ...c, shared: false, rev: n.rev + 1 })),
    shareNote: vi.fn(async (n: Note) => ok({ ...n, shared: true })),
    removeNote: vi.fn(async () => ok(null)),
    readChapters: vi.fn(async () => ok(new Set<string>())),
    markChapters: vi.fn(async (ids: Iterable<string>) => ok(new Set(ids))),
    letter: vi.fn(async () => ok(letter)),
    saveLetter: vi.fn(async (text: string, rev: number | null) => ok(letter = { ...letter, draft: { text, rev: (rev ?? 0) + 1 } })),
    publishLetter: vi.fn(async () => ok(letter = { ...letter, published: { version: 1, text: letter.draft!.text, publishedAt: "2026-12-22T10:00:00Z" } })),
  };
  const data = { ...base, ...(more as Partial<typeof base>) };
  review = teacherReview(data);
  reader = createReader(root, root.firstElementChild as HTMLElement, work, {}, review.parts);
  await settle();
  return data;
}

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event("close")); };
  document.body.innerHTML = "<div data-predani-rad><div data-predani-tijelo></div></div>";
  root = document.body.firstElementChild as HTMLElement;
});
afterEach(async () => { await review.close(); reader.destroy(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("the teacher's submitted work", () => {
  it("marks notes in the text and lists them", async () => {
    await open({}, [note("p", "personal", bad)]);
    expect($("#material mark.fr-personal").textContent).toBe("odlomak");
    expect($("#material [data-p=a]").textContent).toBe("Prvi odlomak rada.");
    await press("panel:notes", "#rail");
    expect($("#rail .fr-record p").textContent).toBe(bad);
    expect(document.querySelector("img[src=x]")).toBeNull();
    $("#material mark.fr-personal").click();
    expect($("#modalHeading").textContent).toBe("Uredi bilješku");
  });

  it("saves a new note beside its paragraph, private unless chosen otherwise", async () => {
    const data = await open();
    await press("at:a", "#material");
    expect((actOn("keep") as HTMLButtonElement).disabled).toBe(true);
    type("entry", "  Provjeri izvor.  ");
    await press("keep");
    expect(data.addNote).toHaveBeenCalledWith("personal", expect.objectContaining({ nodeId: "a", quote: "Prvi odlomak rada.", startHint: 0 }), "Provjeri izvor.");
    expect($("#rail .fr-record p").textContent).toBe("Provjeri izvor.");
  });

  it("keeps the dialog and the text when a note was refused", async () => {
    await open({ addNote: async () => refused("unavailable") });
    await press("at:a", "#material");
    type("entry", "Ne izgubi me");
    await press("keep");
    expect(($("#popup") as HTMLDialogElement).open).toBe(true);
    expect(($("#entry") as HTMLTextAreaElement).value).toBe("Ne izgubi me");
    expect($("#notice").textContent).toContain("Nije spremljeno");
  });

  it("keeps the text while the kind changes and asks before erasing", async () => {
    const data = await open({}, [note("p", "personal", "Stara")]);
    await press("panel:notes", "#rail");
    await press("edit:p", "#rail");
    type("entry", "Nova");
    await press("type:feedback");
    expect(($("#entry") as HTMLTextAreaElement).value).toBe("Nova");
    await press("erase");
    expect(data.removeNote).not.toHaveBeenCalled();
    await press("cancelErase");
    expect(($("#entry") as HTMLTextAreaElement).value).toBe("Nova");
    await press("erase"); await press("eraseNow");
    expect(data.removeNote).toHaveBeenCalledOnce();
    expect(document.querySelector("#material mark")).toBeNull();
  });

  it("marks a chapter by its heading, keeps the focus in the contents and takes a refused mark back", async () => {
    const data = await open();
    await press("read:1", "#rail");
    expect([...data.markChapters.mock.calls[0]![0]]).toEqual(["h2"]);
    expect(document.activeElement).toBe(actOn("read:1", "#rail"));
    expect($(".fr-progress b").textContent).toBe("1 od 2");
    data.markChapters.mockResolvedValueOnce(refused("unavailable") as never);
    await press("read:0", "#rail");
    expect($(".fr-progress b").textContent).toBe("1 od 2");
  });

  it("saves the letter after a pause and once more on leaving, with the revision it got", async () => {
    vi.useFakeTimers();
    const data = await open();
    await press("review", "#mast");
    type("reflection", "Dobar"); type("reflection", "Dobar rad.");
    await vi.advanceTimersByTimeAsync(900);
    expect(data.saveLetter.mock.calls).toEqual([["Dobar rad.", null]]);
    type("reflection", "Dobar rad!");
    await review.close();
    expect(data.saveLetter.mock.calls.at(-1)).toEqual(["Dobar rad!", 1]);
  });

  it("publishes only after the check, shares feedback and never the private note", async () => {
    const data = await open({}, [note("p", "personal", "Tajna"), note("f", "feedback", "Pojasni.")]);
    await press("review", "#mast");
    type("reflection", "Dobar rad.");
    await press("check");
    expect(data.publishLetter).not.toHaveBeenCalled();
    expect($("#popup").textContent).toContain("Pojasni.");
    expect($("#popup").textContent).not.toContain("Tajna");
    await press("finish");
    expect(data.publishLetter).toHaveBeenCalledWith(1);
    expect(data.shareNote.mock.calls.map(([n]) => n.id)).toEqual(["f"]);
    expect(actOn("review", "#mast").textContent).toBe("Pregled završen");
  });

  it("saves the review the student has, without private notes, and only once there is one", async () => {
    const files: Blob[] = [];
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: (file: Blob) => { files.push(file); return "blob:x"; }, revokeObjectURL: () => {} }));
    await open({}, [note("p", "personal", "Tajna"), note("f", "feedback", "Pojasni.")]);
    await press("exports", "#mast");
    expect(actOn("shared", "#popup")).toBeNull();
    await press("review", "#mast"); type("reflection", "Dobar rad."); await press("check"); await press("finish");
    await press("shared", "#popup");
    const text = await new Promise((done) => { const read = new FileReader(); read.onload = () => done(read.result); read.readAsText(files[0]!); });
    expect(text).toContain("Dobar rad."); expect(text).toContain("Pojasni."); expect(text).not.toContain("Tajna");
  });

  it("prints the whole work and puts the sheet away", async () => {
    await open();
    window.dispatchEvent(new Event("beforeprint")); window.dispatchEvent(new Event("beforeprint"));
    expect([...document.querySelectorAll("#fr-print p")].map((p) => p.textContent)).toEqual(["Prvi odlomak rada.", "Drugi odlomak."]);
    window.dispatchEvent(new Event("afterprint"));
    expect($("#fr-print")).toBeNull();
  });

  it("publishes nothing when another tab changed the letter", async () => {
    const data = await open({ saveLetter: vi.fn(async () => refused("conflict")) });
    await press("review", "#mast");
    type("reflection", "Moja verzija");
    await press("check"); await press("finish");
    expect(data.publishLetter).not.toHaveBeenCalled();
    expect($("#notice").textContent).toContain("drugoj kartici");
  });

  it("says what was not read instead of showing it as empty", async () => {
    await open({ notes: async () => refused("unavailable"), letter: async () => refused("unavailable") });
    await press("panel:notes", "#rail");
    expect($("#rail .fr-sidebody").textContent).toContain("nisu učitale");
    await press("review", "#mast");
    expect(($("#popup") as HTMLDialogElement).open).toBe(false);
  });

  it("reads again only what was not read, and keeps a mark made meanwhile", async () => {
    const notes = vi.fn(async (): Promise<Answer<Note[]>> => refused("unavailable"));
    const data = await open({ notes });
    await press("read:0", "#rail");
    await press("panel:notes", "#rail");
    notes.mockResolvedValueOnce(ok([note("p", "personal", "Stigla je")]));
    await press("again", "#rail");
    expect($("#rail .fr-record p").textContent).toBe("Stigla je");
    expect(data.readChapters).toHaveBeenCalledOnce();
    await press("panel:contents", "#rail");
    expect($(".fr-progress b").textContent).toBe("1 od 2");
  });
});
