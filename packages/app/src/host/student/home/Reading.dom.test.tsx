// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { Reading } from "./Reading";
import { BASE, button, clean, mountNode, press, task } from "./task-desk.test-support";
import type { PaperReader } from "../read/paper";

HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
afterEach(clean);
const row = task(1, "rad", 1, "Ogledni zadatak", { feedback: "new" });
const reader: PaperReader = { cover: async () => null, text: async () => null };

it("retries, keeps thread metadata on the opening comment, and links to this work", async () => {
  const comments = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce([{
    state: "resolved", mandatory: true, place: { type: "title", quote: "Ogledni citat" },
    suggestion: { text: "Ogledni prijedlog" }, comments: [
      { id: "1", role: "teacher", body: "Dopuni.", createdWindow: "2026-03-05T12:00:00Z" },
      { id: "2", role: "student", body: "Dopunjeno.", createdWindow: "2026-03-06T12:00:00Z" },
      { id: "3", role: "student", body: null, createdWindow: "2026-03-07T12:00:00Z" },
    ],
  }]);
  const { host } = await mountNode(<Reading base={BASE} row={row} reader={{ ...reader, comments }} comments />);
  await press(button(host, "Novi komentari"));
  await press(button(document, "Pokušaj ponovno"));
  const notes = document.querySelectorAll("article");
  expect(notes).toHaveLength(2);
  expect(notes[0]?.textContent).toContain("Student · Riješeno");
  expect(notes[0]?.querySelector("blockquote")).toBeNull();
  expect(notes[1]?.textContent).toContain("Nastavnik · Obvezna dorada · Riješeno");
  expect(notes[1]?.querySelector("blockquote")?.textContent).toBe("Ogledni citat");
  expect(notes[1]?.textContent).toContain("Prijedlog · Ogledni prijedlog");
  expect(document.querySelector("a")?.getAttribute("href")).toBe(BASE + "/student/radni-prostor/" + row.id + "/povratno");
  await press(button(document, "Zatvori"));
  expect(document.querySelector("[data-reading]")).toBeNull();
});

it("renders structured text even without a plain excerpt, without executing markup", async () => {
  const leaf = { type: "text", text: "<img src=x>", marks: ["bold", { type: "italic" }] };
  const doc = { nodes: [
    { type: "heading", level: 3, children: [leaf] },
    { type: "bulletItem", children: [leaf] }, { type: "bulletItem", children: [leaf] },
    { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [leaf] }] }] },
  ] };
  const text = vi.fn().mockResolvedValue({ document: JSON.stringify(doc), blocks: [], language: "hr", short: true });
  const { host } = await mountNode(<Reading base={BASE} row={row} reader={{ ...reader, text }} />);
  await press(button(host, "Pregled rada"));
  expect(document.querySelector("h3 em strong")?.textContent).toBe(leaf.text);
  expect(document.querySelectorAll("ul > li")).toHaveLength(2);
  expect(document.querySelector("table tbody td")?.textContent).toBe(leaf.text);
  expect(document.querySelector("img")).toBeNull();
});
