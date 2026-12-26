// @vitest-environment jsdom
// The frame's elements, ids and order are the prototype's (editor-nastavnik-predano/dist/predaja/index.html); its stylesheet depends on them.
import { act, createElement as h, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import SubmittedView, { type SubmittedViewHandle, type SubmittedViewProps } from "./SubmittedView";
import type { ReaderData } from "./reader-model";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const sample: ReaderData = {
  title: "Ogledni rad", workType: "Seminarski rad", student: "Ana Primjer", teacher: "Ivo Ogledni", institution: "Ogledni fakultet",
  receiptId: "oznaka-1", revision: 3, railLabel: "Nastavnički pregled", railTitle: "Moj pregled",
  versions: [
    { revision: 1, at: "2026-11-17T09:00:00Z", text: null },
    { revision: 2, at: "2026-11-28T09:00:00Z", text: new Map([["a", "Prvi odlomak."], ["x", "Uklonjeni odlomak."]]) },
    { revision: 3, at: "2026-12-11T13:32:00Z", text: new Map([["a", "Prvi dopunjeni odlomak."], ["b", "Drugi odlomak."]]) },
  ],
  chapters: [{ title: "Uvod", blocks: ["a"] }, { title: "Zaključak", blocks: ["b"] }],
  comments: [
    { id: "k1", resolved: false, body: "Pojasni.", anchor: { block: "a", start: 5, end: 15, quote: "dopunjeni " }, replies: [{ who: "Ana Primjer", text: "Hoću." }] },
    { id: "k2", resolved: true, body: "U redu.", anchor: null, replies: [] },
  ],
};

let root: Root;
let narrow: boolean;
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const actOn = (command: string, scope = "body") => $(scope + ` [data-act="${command}"]`);
const click = (el: HTMLElement) => act(() => { el.focus(); el.click(); });
const key = (name: string, el: Element = document.activeElement!) => act(() => { el.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })); });
const render = (more: Partial<SubmittedViewProps> = {}) => act(() => root.render(h(SubmittedView, { data: sample, ...more })));
const again = (more: Partial<SubmittedViewProps> = {}) => {
  act(() => root.unmount());
  root = createRoot(document.body.firstElementChild!);
  render(more);
};

beforeEach(() => {
  narrow = false;
  vi.stubGlobal("matchMedia", () => ({ get matches() { return narrow; } }));
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new Event("close")); };
  document.body.innerHTML = "<div></div>";
  root = createRoot(document.body.firstElementChild!);
  render();
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

describe("frame of a submitted work", () => {
  it("has the prototype's structure in its order, with the standing notice above the text", () => {
    expect([...document.querySelectorAll("[data-predani-tijelo] > [id], #folio [id]:not([id^=part-])")].map((el) => el.tagName.toLowerCase() + "#" + el.id)).toEqual(
      ["div#folio", "header#mast", "div#spread", "section#reading", "div#bar", "p#standing", "div#flow", "article#material", "button#veil", "aside#rail", "nav#pocket",
        "div#return-spot", "div#float", "dialog#popup", "div#notice"]);
    expect([...$("#rail").children].map((el) => el.className)).toEqual(["fr-phone fr-dhead", "fr-wide", "fr-side-tabs", "fr-sidebody", "fr-last"]);
    expect([...$("#mast").children].map((el) => el.className || el.tagName)).toEqual(["fr-brand", "NAV", "fr-actions"]);
    expect($("#material").className).toBe("fr-sheet");
    expect($("[data-predani-rad]").dataset.paper).toBe("light");
  });

  it("marks the open reading and opens the chosen one", () => {
    expect($("#mast nav [aria-current=page]").textContent).toBe("Cijeli rad");
    click(actOn("view:diff", "#mast"));
    expect($("#mast nav [aria-current=page]").textContent).toBe("Usporedba");
    expect(document.activeElement).toBe(actOn("view:diff", "#mast"));
    expect($("#material .fr-differ ins").textContent).toBe("dopunjeni");
    expect($("#material").textContent).toContain("Uklonjeni odlomci");
    expect($("#material .fr-chapter:last-child .fr-differ p").textContent).toBe("Uklonjeni odlomak.");
  });

  it("changes the tab on a wide screen without a drawer", () => {
    click(actOn("panel:remarks", "#rail"));
    expect($(".fr-sidebody").textContent).toContain("Pojasni.");
    expect($(".fr-sidebody").textContent).not.toContain("U redu.");
    expect($("#rail").className).toBe("");
    expect($("#reading").hasAttribute("inert")).toBe(false);
    click(actOn("filter:all"));
    expect($(".fr-sidebody").textContent).toContain("U redu.");
  });

  it("opens the drawer on a narrow screen, keeps the page behind it inert and returns the focus on Escape", () => {
    narrow = true;
    const opener = actOn("panel:remarks", "#pocket");
    click(opener);
    expect($("#rail").className).toBe("shown");
    expect($("#veil").hidden).toBe(false);
    for (const id of ["#mast", "#reading", "#pocket"]) expect($(id).hasAttribute("inert")).toBe(true);
    expect(document.activeElement).toBe(actOn("hideAside", "#rail"));
    key("Escape");
    expect($("#rail").className).toBe("");
    expect($("#veil").hidden).toBe(true);
    expect($("#reading").hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(opener);
  });

  it("shows the submission as its own panel in the drawer", () => {
    narrow = true;
    click(actOn("panel:info", "#pocket"));
    expect($("#rail .fr-dhead b").textContent).toBe("O predaji");
    expect($(".fr-sidebody").textContent).toContain("11. prosinca 2026. u 14:32");
    click($("#veil"));
    expect($("#rail").className).toBe("");
  });

  it("closes the drawer when the window becomes wide", () => {
    narrow = true;
    click(actOn("panel:contents", "#pocket"));
    narrow = false;
    act(() => { window.dispatchEvent(new Event("resize")); });
    expect($("#rail").className).toBe("");
    expect($("#mast").hasAttribute("inert")).toBe(false);
  });

  it("puts the prototype's class for reading without distractions on the frame and leaves with Escape", () => {
    click(actOn("focus"));
    expect($("[data-predani-tijelo]").className).toBe("fr-full");
    expect(document.activeElement).toBe(actOn("focus"));
    key("Escape");
    expect($("[data-predani-tijelo]").className).toBe("");
  });

  it("opens and closes a panel from outside", () => {
    narrow = true;
    const ref = createRef<SubmittedViewHandle>();
    again({ ref });
    act(() => ref.current!.show("info"));
    expect($("#rail").className).toBe("shown");
    act(() => ref.current!.hide());
    expect($("#rail").className).toBe("");
  });
});

describe("reading", () => {
  it("goes from a comment to its place and offers the way back", () => {
    click(actOn("panel:remarks", "#rail"));
    click(actOn("remark:k1", "#rail"));
    expect($("#material .fr-hit").textContent).toBe("dopunjeni ");
    expect($("#material [data-p=a]").textContent).toBe("Prvi dopunjeni odlomak.");
  });

  it("marks a place across our engine's own elements", () => {
    again({ ports: { fill: (p, id) => { p.innerHTML = id === "a" ? "Prvi <em>dopu</em>njeni odlomak." : "Drugi odlomak."; } } });
    click(actOn("at:a"));
    click(actOn("remark:k1", "#popup"));
    expect([...document.querySelectorAll("#material .fr-hit")].map((m) => m.textContent)).toEqual(["dopu", "njeni "]);
    expect($("#material [data-p] em").textContent).toBe("dopu");
  });

  it("finds text and opens the first result with Enter", () => {
    click(actOn("search"));
    const input = $("#query") as HTMLInputElement;
    act(() => { input.value = "drugi"; input.dispatchEvent(new Event("input", { bubbles: true })); });
    expect($("#fr-results [role=status]").textContent).toBe("Rezultati: 1");
    key("Enter", input);
    expect($("#material .fr-hit").textContent).toBe("Drugi");
  });

  it("asks for a version whose text is not read yet and shows it when it comes", () => {
    const onVersion = vi.fn();
    again({ ports: { onVersion } });
    click(actOn("compare:1", "#rail"));
    expect(onVersion).toHaveBeenCalledWith(1);
    expect($("#material [role=status]").textContent).toBe("Učitavam verziju 1.");
    render({ ports: { onVersion }, data: { ...sample, versions: sample.versions.map((v) => (v.revision === 1 ? { ...v, text: new Map([["a", "Prvi odlomak."]]) } : v)) } });
    expect($("#material .fr-differ ins").textContent).toBe("dopunjeni");
  });

  it("names a changed heading as changed, not as removed", () => {
    const text = (heading: string) => new Map([["n", heading], ["a", "Isti odlomak."]]);
    again({ data: { ...sample, comments: [], chapters: [{ title: "Novi naslov", blocks: ["a"] }],
      versions: [{ revision: 2, at: "2026-11-28T09:00:00Z", text: text("Stari naslov") }, { revision: 3, at: "2026-12-11T13:32:00Z", text: text("Novi naslov") }] } });
    click(actOn("view:diff", "#mast"));
    expect([...document.querySelectorAll("#material h2")].map((x) => x.textContent)).toEqual(["Promijenjeni naslovi"]);
    expect($("#material .fr-differ p").innerHTML).toBe("<del>Stari</del> <ins>Novi</ins> naslov");
    expect($("#material .fr-differ").querySelector("button")).toBeNull();
  });

  it("gives the application a place under the submission and takes it back", () => {
    const onReceiptShown = vi.fn();
    again({ ports: { onReceiptShown } });
    expect(onReceiptShown).not.toHaveBeenCalled();
    click(actOn("view:receipt", "#mast"));
    expect(onReceiptShown.mock.lastCall![0]).toBe($("#material").lastElementChild);
    click(actOn("view:read", "#mast"));
    expect(onReceiptShown).toHaveBeenLastCalledWith(null);
    expect(onReceiptShown).toHaveBeenCalledTimes(2);
  });

  it("lets a role replace a part, as the student's prototype does", () => {
    again({ parts: (kit) => ({ pills: () => (kit.panel() === "info" ? "" : kit.pills()), mainAction: () => kit.B("panel:info", "Potvrda", "FileCheck2", "primary fr-mainact") }) });
    expect(document.querySelector("#rail .fr-side-tabs")).not.toBeNull();
    click($("#mast .fr-mainact"));
    expect(document.querySelector("#rail .fr-side-tabs")).toBeNull();
  });
});

describe("safety of the copied script", () => {
  const bad = `<img src=x onerror="alert(1)">'"&`;

  it("shows markup in any field as plain text", () => {
    again({ data: {
      ...sample, title: bad, workType: bad, student: bad, teacher: bad, institution: bad, receiptId: bad, railTitle: bad, railLabel: bad,
      versions: [{ revision: 2, at: "2026-11-28T09:00:00Z", text: new Map([["a", bad + " staro"]]) }, { revision: 3, at: bad, text: new Map([["a", bad]]) }],
      chapters: [{ title: bad, blocks: ["a"] }],
      comments: [{ id: bad, resolved: false, body: bad, anchor: { block: "a", start: 0, end: bad.length, quote: bad }, replies: [{ who: bad, text: bad }] }],
    } });
    const clean = () => {
      expect([...document.querySelectorAll("img")].every((img) => img.getAttribute("src") === "/aplikacija/favicon.svg")).toBe(true);
      expect(document.querySelector("[onerror]")).toBeNull();
    };
    clean();
    expect($("#material h1").textContent).toBe(bad);
    expect($("#material [data-p]").textContent).toBe(bad);
    for (const command of ["panel:remarks", "view:receipt", "view:diff", "view:read", "at:a", "dismiss", "menu", "dismiss", "exports", "dismiss", "search"]) { click(actOn(command)); clean(); }
    const input = $("#query") as HTMLInputElement;
    act(() => { input.value = bad; input.dispatchEvent(new Event("input", { bubbles: true })); });
    expect($("#fr-results mark").textContent).toBe(bad);
    clean();
    click(actOn("result:0"));
    expect($("#material .fr-hit").textContent).toBe(bad);
    clean();
  });

  it("puts no inline style, script or handler in its markup, which the page policy refuses", () => {
    const written = vi.spyOn(Element.prototype, "innerHTML", "set");
    again();
    for (const command of ["menu", "exports", "appearance", "search", "view:diff", "view:receipt", "panel:remarks"]) click(actOn(command));
    const markup = written.mock.calls.map(([html]) => String(html)).join("");
    written.mockRestore();
    expect(markup.length).toBeGreaterThan(1000);
    expect(markup).not.toMatch(/<script|<style|\sstyle=|\son[a-z]+=/i);
  });

  it("keeps nothing in the browser's storage and stops listening when it is put away", () => {
    const stored = vi.spyOn(Storage.prototype, "setItem");
    click(actOn("appearance"));
    click(actOn("set:paper:dark"));
    expect($("[data-predani-rad]").dataset.paper).toBe("dark");
    expect(stored).not.toHaveBeenCalled();
    stored.mockRestore();
    act(() => root.render(null));
    expect(document.querySelector("#folio")).toBeNull();
    const pressed = new KeyboardEvent("keydown", { key: "f", bubbles: true, cancelable: true });
    document.body.dispatchEvent(pressed);
    expect(pressed.defaultPrevented).toBe(false);
  });

  it("puts every reading setting back, the theme too", () => {
    let theme: "light" | "dark" = "light";
    again({ ports: { theme: { get: () => theme, set: (next) => { theme = next; } } } });
    for (const command of ["appearance", "set:paper:dark", "set:sans:true", "size:10", "normal"]) click(actOn(command));
    expect(theme).toBe("dark");
    expect($("[data-predani-rad]").dataset.paper).toBe("light");
    expect($("[data-predani-tijelo]").className).toBe("");
    expect($("#popup .fr-between b").textContent).toBe("100 %");
  });

  it("marks a place to go on from, and says when it was not saved", async () => {
    const onPlace = vi.fn(async (_: string | null) => true), flush = () => act(async () => {});
    again({ ports: { onPlace } });
    expect(actOn("bookmark")).toBeNull();
    render({ ports: { onPlace }, data: { ...sample, place: null } });
    click(actOn("bookmark")); click($('#popup [data-act^="mark:"]')); await flush();
    const marked = onPlace.mock.calls[0]![0]!;
    expect(sample.chapters.flatMap((c) => c.blocks)).toContain(marked);
    expect(actOn("bookmark").getAttribute("aria-label")).toBe("Nastavi čitati ili promijeni oznaku");
    click(actOn("bookmark")); click(actOn("resume"));
    expect($("#material .fr-hit").closest<HTMLElement>("[data-p]")!.dataset.p).toBe(marked);
    onPlace.mockResolvedValueOnce(false);
    click(actOn("bookmark")); click(actOn("unmark")); await flush();
    expect($("#notice").textContent).toContain("nije spremljena");
    expect(actOn("bookmark").getAttribute("aria-label")).toContain("Nastavi čitati");
  });

  it("states no size for a text that was not read", () => {
    again({ data: { ...sample, versions: sample.versions.map((v) => ({ ...v, text: null })), chapters: [] } });
    expect($("#bar").textContent).not.toMatch(/riječ|poglavlj/);
  });

  it("leaves the keys to a field the reader is typing in", () => {
    again({ parts: () => ({ foot: () => "<textarea></textarea>" }) });
    key("f", $("#rail textarea"));
    expect($("[data-predani-tijelo]").className).toBe("");
  });
});

describe("sentence links in the submitted text", () => {
  it("keeps the occurrence and revision across formatting and ignores decorations", () => {
    const text = "Isto 🙂. Isto 🙂.";
    const data = { ...sample, versions: [{ revision: 3, at: sample.versions[2]!.at, text: new Map([["a", text]]) }] };
    again({ data, ports: { replayPath: "/r", fill(p, id) {
      if (id === "a") p.innerHTML = "Isto 🙂. <strong>Is</strong><span data-atom>7</span>to 🙂.";
    } } });
    click(actOn("menu"));
    click(actOn("sentences"));
    const links = [...document.querySelectorAll<HTMLAnchorElement>('[data-p="a"] a')];
    expect(links.map(a => a.getAttribute("href"))).toEqual([
      "/r?recenica=a%2F0%2F8&predano=3", "/r?recenica=a%2F9%2F17&predano=3", "/r?recenica=a%2F9%2F17&predano=3",
    ]);
    expect(links.map(a => a.tabIndex)).toEqual([0, 0, -1]);
    expect(document.querySelector("[data-atom] a")).toBeNull();
    key("Escape");
    expect(document.querySelector("[data-p] a")).toBeNull();
  });

  it("only highlights a returned sentence in the exact displayed version", () => {
    try {
      for (const pin of [2, 3]) {
        history.replaceState(null, "", "?recenica=b/0/14&predano=" + pin);
        again({ ports: { replayPath: "/r" } });
        expect(document.querySelector(".fr-hit")?.textContent).toBe(pin === 3 ? "Drugi odlomak." : undefined);
      }
    } finally { history.replaceState(null, "", "/"); }
  });
});
