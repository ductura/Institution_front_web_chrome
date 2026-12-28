// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
import { clean, mountNode, task } from "./task-desk.test-support";
import type { PaperReader } from "../read/paper";
import { DraftSheet, TaskSheet } from "./Sheet";
import type { TaskRow } from "./model";

afterEach(clean);
const long = { blocks: [{ kind: "h" as const, text: "Uvod" }, { kind: "p" as const, text: "Tekst rada." }], short: false, language: "en" as const };
const reader = (more: Partial<PaperReader> = {}): PaperReader => ({ text: async () => long, cover: async () => ({ university: null, faculty: "Ogledni fakultet", author: "Ogledna Osoba" }), ...more });
const draw = async (row: TaskRow, from = reader()) => (await mountNode(h(TaskSheet, { row, reader: from, href: "/rad" }))).host.firstElementChild as HTMLElement;
const caret = (sheet: HTMLElement) => sheet.querySelector(".caret, [class*=caret]");

describe("the sheet of the chosen task", () => {
  it("shows a work where the writing stopped, in its language, as a picture and not as text to read out", async () => {
    const text = vi.fn(async () => long);
    const sheet = await draw(task(1, "rad", 5, "Esej"), reader({ text }));
    expect(text).toHaveBeenCalledWith(task(1, "rad", 5, "Esej").id, "end");
    expect(sheet.textContent).toBe("UvodTekst rada.");
    expect(sheet.querySelector('[aria-hidden="true"][lang="en"]')).not.toBeNull();
    expect(caret(sheet)).not.toBeNull();
    // The main button beside it is the one link for the keyboard.
    const over = sheet.querySelector("a")!;
    expect([over.getAttribute("href"), over.tabIndex, over.getAttribute("aria-hidden")]).toEqual(["/rad", -1, "true"]);
  });
  it("shows the cover of a task that is not started, with the faculty, the author and the month of the deadline", async () => {
    const text = vi.fn(async () => long);
    const sheet = await draw(task(1, "zadatak", 5, "Esej"), reader({ text }));
    expect(sheet.dataset.sheet).toBe("cover");
    expect(sheet.textContent).toBe("Ogledni fakultetOgledni kolegij 1EsejOgledna Osobaožujak 2099.");
    expect(text).not.toHaveBeenCalled();
    const bare = await draw(task(1, "zadatak", 5, "Esej"), reader({ cover: async () => null }));
    expect(bare.textContent).toBe("Ogledni kolegij 1Esejožujak 2099.");
  });
  it("stands in with the cover when the text cannot be read", async () => {
    expect((await draw(task(1, "rad", 5, "Esej"), reader({ text: async () => null }))).dataset.sheet).toBe("cover");
    expect((await draw(task(1, "predano", -5, "Esej"), reader({ text: async () => ({ ...long, blocks: [] }) }))).dataset.sheet).toBe("cover");
  });
  it("carries the teacher's comment on a returned work and the stamp on a submitted one", async () => {
    const returned = await draw(task(1, "rad", 5, "Esej", { revision: { dueAt: null, createdAt: "2099-03-01T09:00:00Z", comment: "  Dopunite izvore. " } }));
    expect(returned.querySelector("b")?.parentElement?.textContent).toBe("NastavnikDopunite izvore.");
    expect((await draw(task(1, "rad", 5, "Esej", { revision: { dueAt: null, createdAt: "2099-03-01T09:00:00Z", comment: " " } }))).textContent).not.toContain("Nastavnik");
    const sent = await draw(task(1, "predano", -5, "Esej", { submitted: { submittedAt: "2099-02-20T12:00:00Z", afterDeadline: true } }));
    expect(sent.textContent).toContain("Predano20. veljače 2099. u 13:00, nakon roka");
    expect(caret(sent)).toBeNull();
  });
  it("tells what the notice is about before it is opened, without reading anything", async () => {
    const text = vi.fn(), cover = vi.fn();
    const sheet = await draw(task(1, "obavijest", 5, "Esej"), { text, cover } as unknown as PaperReader);
    expect(sheet.dataset.sheet).toBe("notice");
    expect(sheet.textContent).toContain("Prije nego što počnete pisati");
    expect(text).not.toHaveBeenCalled();
    expect(cover).not.toHaveBeenCalled();
  });
  it("never shows the text of another task that answers late", async () => {
    const waiting = new Map<string, (value: typeof long) => void>();
    const from = reader({ text: (id) => new Promise((resolve) => waiting.set(id, resolve)) });
    const [a, b] = [task(1, "rad", 5, "A"), task(2, "rad", 6, "B")];
    const { host, again } = await mountNode(h(TaskSheet, { row: a, reader: from, href: "/a" }));
    await again(h(TaskSheet, { row: b, reader: from, href: "/b" }));
    await act(async () => waiting.get(a.id)!({ ...long, blocks: [{ kind: "p", text: "Tuđi tekst" }] }));
    expect(host.textContent).toBe("");
    await act(async () => waiting.get(b.id)!(long));
    expect(host.textContent).toBe("UvodTekst rada.");
  });
});

it("a skica shows its end with the caret, an empty one only the caret", async () => {
  const draft = { id: "s", title: "", updatedAt: 1, rev: 0, words: 2, blocks: [{ kind: "p" as const, text: "Moja skica" }] };
  const { host, again } = await mountNode(h(DraftSheet, { draft, href: "/s" }));
  expect(host.textContent).toBe("Moja skica");
  expect(caret(host)).not.toBeNull();
  await again(h(DraftSheet, { draft: { ...draft, blocks: [] }, href: "/s" }));
  expect(host.textContent).toBe("");
  expect(caret(host)).not.toBeNull();
});
