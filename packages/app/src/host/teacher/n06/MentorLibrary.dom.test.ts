// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { notePagePerson } from "@/client/page-person";
import { FAKE_BANK } from "../comment-bank/fake-port";
import { MentorLibrary } from "./MentorLibrary";

const notes = vi.hoisted(() => ({ readNotes: vi.fn(), appendNote: vi.fn() }));
const bank = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn() }));
const host = vi.hoisted(() => ({ role: "teacher", base: "/aplikacija" }));
vi.mock("../n05/review", () => notes);
vi.mock("../comment-bank/port", () => ({ commentBankPort: bank }));
vi.mock("../../context", () => ({ useHost: () => host }));
vi.mock("../../settings/region/use-region", () => ({ useRegion: () => ({ dateTime: () => "Danas" }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
const onInsert = vi.fn();
const onClose = vi.fn();
const show = (open: "notes" | "templates" | null, documentId = "work") => act(async () => {
  root.render(h(MentorLibrary, { documentId, open, onClose, onInsert }));
});
const find = (name: string) => [...document.querySelectorAll("button")].find(el => el.textContent === name)!;
const click = (name: string) => act(async () => find(name).click());
const fill = (selector: string, value: string) => act(async () => {
  const field = document.querySelector(selector)!;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")!.set!.call(field, value);
  field.dispatchEvent(new Event("input", { bubbles: true }));
});

beforeEach(() => {
  host.role = "teacher";
  root = createRoot(document.createElement("div"));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  notes.readNotes.mockResolvedValue([]);
  bank.read.mockResolvedValue({ kind: "ready", entries: FAKE_BANK });
});
afterEach(async () => {
  await act(async () => root.unmount());
  notePagePerson(null);
  vi.resetAllMocks();
});

it("does not fetch private data in a student session or with both windows closed", async () => {
  await show(null);
  host.role = "student";
  await show("templates");
  await show("notes");
  expect(notes.readNotes).not.toHaveBeenCalled();
  expect(bank.read).not.toHaveBeenCalled();
  expect(document.querySelector("dialog")).toBeNull();
});

it("preserves a closed draft, appends privately and never publishes to comments", async () => {
  notes.appendNote.mockResolvedValue({ id: "n", text: "Podsjetnik", createdAt: "2026-03-08T17:00:00Z" });
  await show("notes");
  await fill("textarea", " Podsjetnik ");
  await show(null);
  await show("notes");
  expect(document.querySelector("textarea")!.value).toBe(" Podsjetnik ");
  await click("Spremi");
  expect(notes.appendNote).toHaveBeenCalledExactlyOnceWith("work", "Podsjetnik");
  expect(document.querySelector("textarea")!.value).toBe("");
  expect(document.body.textContent).toContain("Podsjetnik");
  expect(onInsert).not.toHaveBeenCalled();
  expect(bank.save).not.toHaveBeenCalled();
});

it("keeps an unconfirmed draft and requires a list check before resubmission", async () => {
  notes.appendNote.mockResolvedValue(null);
  await show("notes");
  await fill("textarea", "Pogledaj prilog");
  await click("Spremi");
  expect(document.querySelector("textarea")!.value).toBe("Pogledaj prilog");
  expect(find("Spremi")).toBeUndefined();
  await click("Osvježi popis");
  expect(notes.readNotes).toHaveBeenCalledTimes(2);
  expect(find("Spremi").disabled).toBe(false);
});

it("does not leak notes when the document or signed-in person changes", async () => {
  let answer!: (rows: unknown[]) => void;
  notes.readNotes.mockReturnValueOnce(new Promise(resolve => { answer = resolve; }));
  await show("notes");
  await show("notes", "other");
  await act(async () => answer([{ id: "n", text: "Stari rad" }]));
  expect(document.body.textContent).not.toContain("Stari rad");
  await fill("textarea", "Privatno");
  notePagePerson("b".repeat(64));
  await click("Spremi");
  expect(notes.appendNote).not.toHaveBeenCalled();
  await show("notes", "other");
  expect(document.querySelector("textarea")!.value).toBe("");
});

it("keeps closed drafts out of the DOM and forgets both when the teacher changes", async () => {
  notePagePerson("a".repeat(64));
  await show("notes");
  await fill("textarea", "Privatni podsjetnik");
  await show("templates");
  await fill("textarea", "Nedovršeni predložak");
  await show(null);
  expect(document.querySelector("dialog, textarea")).toBeNull();
  expect(document.body.textContent).not.toContain("Privatni podsjetnik");
  await show("templates");
  expect(document.querySelector("textarea")!.value).toBe("Nedovršeni predložak");
  await show(null);
  notePagePerson("b".repeat(64));
  await show("notes");
  expect(document.querySelector("textarea")!.value).toBe("");
  await show("templates");
  expect(document.querySelector("textarea")!.value).toBe("");
  expect(notes.appendNote).not.toHaveBeenCalled();
  expect(bank.save).not.toHaveBeenCalled();
});

it("shows the sample templates alongside personal entries and filters before insertion", async () => {
  bank.read.mockResolvedValueOnce({ kind: "unavailable" });
  await show("templates");
  expect(document.body.textContent).toContain("nije dostupna");
  await click("Pokušaj ponovno");
  expect(document.body.textContent).toContain("Pojasni pojam");
  await fill("input[type=search]", "tvrdnje");
  await click("Umetni u komentar");
  expect(onInsert).toHaveBeenCalledExactlyOnceWith(FAKE_BANK[0]!.body);
  expect(onClose).toHaveBeenCalledOnce();
  expect(notes.readNotes).not.toHaveBeenCalled();
});

it("adds a personal template only after confirmation and preserves the private draft", async () => {
  const entry = { ...FAKE_BANK[0], id: "new", label: "Novi", body: "Provjeri navod" };
  bank.save.mockResolvedValue({ kind: "saved", entry });
  await show("notes");
  await fill("textarea", "Samo za mene");
  await show("templates");
  await fill("input:not([type=search])", "Novi");
  await fill("textarea", entry.body);
  await click("Spremi");
  expect(bank.save).toHaveBeenCalledExactlyOnceWith({ label: "Novi", text: entry.body, category: null, kind: "sugg" });
  expect(document.body.textContent).toContain(entry.body);
  await show("notes");
  expect(document.querySelector("textarea")!.value).toBe("Samo za mene");
});

it("searches the built-in templates even when the personal bank is empty", async () => {
  bank.read.mockResolvedValueOnce({ kind: "ready", entries: [] });
  await show("templates");
  expect(document.body.textContent).toContain("Pojasni pojam");
  expect(document.querySelector('input[type="search"]')).not.toBeNull();
  await fill('input[type="search"]', "nepostojeci predlozak");
  expect(document.body.textContent).toContain("Nema pronađenih predložaka.");
  await fill('input[type="search"]', "oznaci stranicu");
  expect(document.body.textContent).not.toContain("Pojasni pojam");
  expect(document.body.textContent).toContain("Navedi izvor");
  await click("Umetni u komentar");
  expect(onInsert).toHaveBeenCalledExactlyOnceWith("Navedi izvor za ovu tvrdnju i označi stranicu.");
  expect(bank.save).not.toHaveBeenCalled();
});
