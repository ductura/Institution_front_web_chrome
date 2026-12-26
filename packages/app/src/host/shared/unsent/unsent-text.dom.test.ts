// @vitest-environment jsdom
// A teacher's unsent text: what is kept when the session ends, for whom, and where it goes back. Every text is invented.
import { afterEach, describe, expect, it, vi } from "vitest";

import { TEACHER_COPY_KEY_PREFIX } from "@/client/device-forget";
import { fillUnsent, keepUnsent, readUnsent, replaceUnsent, UNSENT_TTL_MS, watchTyping, type UnsentCopy } from "./unsent-text";

const ANA = "a".repeat(64);
const IVO = "b".repeat(64);
const copy = (at: number, text = "Ogledni tekst"): UnsentCopy => ({ path: "/aplikacija/nastavnik/zadatak/novi", title: "Novi zadatak", at, fields: [{ label: "Naslov", text, fill: true }] });

function field(label: string, tag: "input" | "textarea" = "textarea", attributes: Record<string, string> = {}) {
  const wrap = document.createElement("label");
  wrap.append(label);
  const made = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
  document.body.append(wrap);
  wrap.append(made);
  return made;
}
const type = (into: HTMLInputElement | HTMLTextAreaElement, text: string) => {
  into.value = text;
  into.dispatchEvent(new Event("input", { bubbles: true }));
};

let typing: ReturnType<typeof watchTyping> | undefined;
afterEach(() => { typing?.close(); typing = undefined; document.body.innerHTML = ""; localStorage.clear(); });

describe("the kept copy", () => {
  it("is read only by the person it was kept for", () => {
    expect(keepUnsent(localStorage, ANA, copy(10))).toBe(true);
    expect(readUnsent(localStorage, IVO, 11)).toEqual([]);
    expect(readUnsent(localStorage, ANA, 11).map((one) => one.copy)).toEqual([copy(10)]);
  });

  it("goes after seven days, whoever reads", () => {
    keepUnsent(localStorage, ANA, copy(10));
    expect(readUnsent(localStorage, IVO, 10 + UNSENT_TTL_MS)).toEqual([]);
    expect(localStorage).toHaveLength(1);
    readUnsent(localStorage, IVO, 11 + UNSENT_TTL_MS);
    expect(localStorage).toHaveLength(0);
  });

  it("says when the storage refused, and never offers a damaged copy or an outside address", () => {
    const full = { ...localStorage, setItem: vi.fn(() => { throw new Error("full"); }) } as unknown as Storage;
    expect(keepUnsent(full, ANA, copy(10))).toBe(false);
    expect(keepUnsent(null, ANA, copy(10))).toBe(false);
    localStorage.setItem(`${TEACHER_COPY_KEY_PREFIX}${ANA}:1`, "{");
    localStorage.setItem(`${TEACHER_COPY_KEY_PREFIX}${ANA}:2`, JSON.stringify({ ...copy(10), path: "//drugdje.test" }));
    expect(readUnsent(localStorage, ANA, 11)).toEqual([]);
  });

  it("is removed once nothing is left of it", () => {
    keepUnsent(localStorage, ANA, copy(10));
    const [one] = readUnsent(localStorage, ANA, 11);
    replaceUnsent(localStorage, { key: one!.key, copy: { ...one!.copy, fields: [] } });
    expect(localStorage).toHaveLength(0);
  });
});

describe("what was typed", () => {
  it("counts a field on the page, not an empty one, a password, a code or a search", () => {
    typing = watchTyping();
    type(field("Naslov", "input"), "Esej");
    type(field("Upute"), "  ");
    type(field("Lozinka", "input", { type: "password" }), "x");
    type(field("Traži", "input", { type: "search" }), "x");
    type(field("Kod", "input", { name: "recovery", autocomplete: "off" }), "x");
    expect(typing.take([])).toEqual([{ label: "Naslov", text: "Esej", fill: true }]);
  });

  it("never keeps what the page promised not to store, and says that it was there", () => {
    typing = watchTyping();
    const written = field("Opis rada");
    written.dataset.notKept = "";
    type(written, "Ogledni unos");
    expect(typing.take([() => ({ fill: true })])).toEqual([]);
    expect(typing.barred()).toBe(true);
    type(written, "");
    expect(typing.barred()).toBe(false);
  });

  it("drops the text of a closed field unless the page still holds it", () => {
    typing = watchTyping();
    const closed = field("Obavijest");
    type(closed, "Nova dvorana");
    closed.parentElement!.remove();
    expect(typing.take([() => null])).toEqual([]);
    expect(typing.take([() => null, (text) => text === "Nova dvorana" ? { fill: false, about: "Ogledni kolegij" } : null]))
      .toEqual([{ label: "Obavijest", text: "Nova dvorana", fill: false, about: "Ogledni kolegij" }]);
  });

  it("does not put back by itself a text whose label stands more than once", () => {
    typing = watchTyping();
    field("Kriterij");
    type(field("Kriterij"), "Argumentacija");
    expect(typing.take([])).toEqual([{ label: "Kriterij", text: "Argumentacija", fill: false }]);
  });
});

describe("putting it back", () => {
  it("fills the one empty field as if typed and never writes over another text", async () => {
    const title = field("Naslov", "input");
    const heard = vi.fn();
    title.addEventListener("input", heard);
    const about = field("Upute");
    about.value = "Već upisano";
    const one = { label: "Naslov", text: "Esej", fill: true };
    const other = { label: "Upute", text: "Staro", fill: true };
    const shown = { label: "Naslov", text: "Komentar", fill: false };
    const { left, first } = await fillUnsent([one, other, shown]);
    expect(title.value).toBe("Esej");
    expect(heard).toHaveBeenCalledOnce();
    expect(first).toBe(title);
    expect(about.value).toBe("Već upisano");
    expect(left).toEqual([other, shown]);
  });
});
