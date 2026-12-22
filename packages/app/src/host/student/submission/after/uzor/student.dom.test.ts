// @vitest-environment jsdom
// The copied screen of a submitted work with our data in it.
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { build } from "../../../../../../../../scripts/js-uzora/js-uzora.mjs";
import opis from "./student.opis.mjs";
import { mountSubmitted, type Place, type Ports, type Rad } from "./student";

const EVIL = `"'><img src=x onerror=alert(1)><b>x</b>`;
const place = (quote: string): Place => ({ block: "p1", version: 3, start: 0, end: quote.length, quote });
const rad = (s = "Tekst", more: Partial<Rad> = {}): Rad => ({
  version: 3, state: "ceka", title: s, kind: s, student: s, initials: s, institution: s, teacher: s, at: s, about: s, words: 5,
  chapters: [{ title: s, literature: false, heading: "h1", blocks: [["h1"], ["p1"]] }],
  versions: [{ v: 2, at: s, short: s }, { v: 3, at: s, short: s }],
  texts: new Map([[2, new Map([["h1", s], ["p1", `${s} staro`]])], [3, new Map([["h1", s], ["p1", s]])]]),
  failed: new Set(),
  comments: [{ ...place(s), id: "t-1", resolved: false, body: s, links: [], replies: [{ role: "teacher", text: s }, { role: "student", text: s }] }],
  tasks: [{ id: "z1", text: s, block: "p1", anchor: place(s) }],
  conclusion: null, details: [[s, s]], replay: null, unread: new Set(), ...more,
});

let root: HTMLElement;
let ports: Ports;
const reply = vi.fn<Ports["reply"]>();
const highlight = vi.fn();
const loadVersion = vi.fn();
const openEditor = vi.fn();
let screen: ReturnType<typeof mountSubmitted> | undefined;
let narrow = false;
const start = (value: Rad) => { screen = mountSubmitted(root, value, ports); };
const $ = <T extends HTMLElement>(q: string) => root.querySelector<T>(q)!;
const press = (command: string, scope = "") => $(`${scope} [data-act="${command}"]`).click();
const type = (field: HTMLInputElement | HTMLTextAreaElement, text: string) => {
  field.value = text;
  field.dispatchEvent(new Event("input", { bubbles: true }));
};

beforeEach(() => {
  vi.clearAllMocks();
  reply.mockResolvedValue(null);
  narrow = false;
  vi.stubGlobal("matchMedia", () => ({ matches: narrow }));
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event("close")); };
  root = document.body.appendChild(document.createElement("div"));
  const sheet = document.createElement("div");
  sheet.innerHTML = '<h1 data-node-id="h1"></h1><p data-node-id="p1"></p>';
  ports = {
    mark: "<i></i>", sheet, extra: document.createElement("div"), highlight, loadVersion, reply, openEditor,
    refresh: () => undefined, download: async () => null, print: () => undefined,
    look: () => ({ theme: "dark", paper: "light", size: 100, sans: false }), applyLook: () => undefined, saveLook: () => undefined,
  };
});
afterEach(() => {
  screen?.destroy();
  screen = undefined;
  root.remove();
  vi.unstubAllGlobals();
});

describe("the copy", () => {
  it("is the prototype's script with only the listed changes", () => {
    expect(readFileSync(new URL("student.js", import.meta.url), "utf8")).toBe(build(opis));
  });
  it("gives a reason for every change", () => {
    for (const change of opis.zamjene) expect(change.razlog.length, change.u).toBeGreaterThan(10);
  });
});

describe("real data in the screen", () => {
  it.each(["ceka", "osvrt", "dorada"] as const)("is always text in the state %s", (state) => {
    start(rad(EVIL, { state, replay: `/r?x=${EVIL}`, conclusion: state === "osvrt" ? { body: EVIL, at: EVIL, items: [] } : null }));
    const clean = (where: string) => {
      expect(root.querySelector("img, b b"), where).toBeNull();
      expect([...root.querySelectorAll("*")].flatMap((n) => n.getAttributeNames()).filter((n) => !/^[a-z][\w-]*$/i.test(n) || n.startsWith("on")), where).toEqual([]);
      expect(root.innerHTML, where).not.toMatch(/<img|<b>x/);
    };
    clean("start");
    for (const command of ["view:diff", "filterdiff", "view:receipt", "view:read", "panel:contents", "panel:remarks", "odgovori:t-1", "menu", "exports", "appearance", "search"]) {
      press(command);
      clean(command);
    }
    type($("#query"), "img");
    expect($("#fr-results").textContent).toContain("Rezultati");
    clean("results");
    if (state === "osvrt") {
      press("panel:letter");
      expect($(".fr-letter").textContent).toBe(EVIL);
      clean("letter");
    }
    if (state === "dorada") {
      press("panel:fixes");
      clean("fixes");
    }
    press("view:read");
    press("bookmark");
    clean("bookmark");
  });
});

describe("the student's screen", () => {
  it("opens the side panel of its state", () => {
    start(rad("Tekst", { state: "dorada" }));
    expect($(".st-stavka b").textContent).toBe("Tekst");
    expect($("#rail .fr-stack .fr-fine").textContent).toContain("Nastavnik traži 1 izmjenu");
    press("zadatak:0");
    expect(highlight).toHaveBeenCalledWith(place("Tekst"));
    press("nastavi");
    press("editor");
    expect(openEditor).toHaveBeenCalledOnce();
  });

  it("sends a reply once and keeps the text when it was refused", async () => {
    start(rad());
    press("panel:remarks");
    press("odgovori:t-1");
    expect($<HTMLButtonElement>('[data-act="salji:t-1"]').disabled).toBe(true);
    reply.mockResolvedValueOnce("Nije potvrđeno");
    type($("[data-odgovor]"), "  Dodano. ");
    press("salji:t-1");
    press("salji:t-1");
    await vi.waitFor(() => expect($("#notice").textContent).toBe("Nije potvrđeno"));
    expect(reply.mock.calls).toEqual([["t-1", "Dodano."]]);
    expect($<HTMLTextAreaElement>("[data-odgovor]").value).toBe("  Dodano. ");
    press("salji:t-1");
    await vi.waitFor(() => expect(root.querySelector("[data-odgovor]")).toBeNull());
  });

  it("does not take a letter typed in a reply for a shortcut", () => {
    start(rad());
    press("panel:remarks");
    press("odgovori:t-1");
    const key = (el: HTMLElement) => el.dispatchEvent(new KeyboardEvent("keydown", { key: "f", bubbles: true, cancelable: true }));
    key($("[data-odgovor]"));
    expect(root.classList.contains("fr-full")).toBe(false);
    key($("#flow"));
    expect(root.classList.contains("fr-full")).toBe(true);
  });

  it("does not show comments that could not be read as none", () => {
    start(rad("Tekst", { comments: [], unread: new Set(["comments"]) }));
    press("panel:remarks");
    expect($("#rail").textContent).toContain("nije moguće učitati");
    expect($("#rail").textContent).not.toContain("Nema otvorenih");
  });

  it("reads an earlier version only for a comparison", () => {
    start(rad("Tekst", { texts: new Map([[3, new Map([["p1", "Tekst"]])]]) }));
    expect(loadVersion).not.toHaveBeenCalled();
    press("view:diff");
    expect(loadVersion).toHaveBeenCalledWith(2);
    screen!.update(rad());
    expect($("#material .fr-differ del").textContent).toBe("staro");
  });

  it("opens and closes the drawer on a narrow screen", () => {
    narrow = true;
    start(rad());
    press("panel:info", "#pocket");
    expect($("#rail").classList.contains("shown")).toBe(true);
    expect($("#reading").inert).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect($("#rail").classList.contains("shown")).toBe(false);
    expect($("#reading").inert).toBe(false);
  });

  it("leaves nothing listening after it is closed", () => {
    start(rad());
    screen!.destroy();
    press("panel:remarks");
    expect(root.querySelector(".fr-record")).toBeNull();
  });
});
