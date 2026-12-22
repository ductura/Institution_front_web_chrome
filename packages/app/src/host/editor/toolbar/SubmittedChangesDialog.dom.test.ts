// @vitest-environment jsdom
// ED-OGL-26: "Izmjene od zadnje predaje" pairs paragraphs by id and shows them one at a time, the sample's `draftDiff`.
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CITATION_MARK, reviewDocOf } from "@/components/editor/review/model";
import { pairChanges, type SubmittedChanges } from "./next-submitted-change";
import { SubmittedChangesDialog } from "./SubmittedChangesDialog";

const h = (id: string, text: string) => ({ id, kind: "heading" as const, level: 1, text });
const p = (id: string | null, text: string) => ({ id, kind: "paragraph" as const, text });

const before = reviewDocOf([h("h", "Uvod"), p("a", "Vrt je velik."), p("b", "Ovo ostaje."), p("c", "Ovo odlazi.")]);
const after = reviewDocOf([h("h", "Uvod"), p("b", "Ovo ostaje."), p("a", "Vrt je malen."), p("d", "Ovo je novo.")]);

describe("pairing the paragraphs of the work with the last submission", () => {
  it("pairs by id, ignores the order, and puts removed paragraphs last", () => {
    expect(pairChanges(before, after).map(({ block, ...rest }) => ({ id: block?.id ?? null, ...rest }))).toEqual([
      { id: "a", before: "Vrt je velik.", after: "Vrt je malen.", heading: "Uvod" },
      { id: "d", before: "", after: "Ovo je novo.", heading: "Uvod" },
      { id: null, before: "Ovo odlazi.", after: "", heading: "Uvod" },
    ]);
  });
  it("does not call a paragraph that only got a new id a change", () => {
    expect(pairChanges(reviewDocOf([p("a", "Isto."), p("b", "Isto.")]), reviewDocOf([p("x", "Isto."), p(null, "Isto.")]))).toEqual([]);
  });
  it("counts a second copy of a paragraph as new, and a citation in words", () => {
    const changes = pairChanges(reviewDocOf([p("a", "Isto.")]), reviewDocOf([p("a", "Isto."), p("b", "Isto."), p("c", `Vrt ${CITATION_MARK}.`)]));
    expect(changes.map((c) => c.after)).toEqual(["Isto.", "Vrt [citat]."]);
  });
});

describe("the dialog", () => {
  let host: HTMLElement;
  let root: Root;
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

  const actions = { onClose: vi.fn(), onShow: vi.fn(), onSubmit: vi.fn(), onHistory: vi.fn() };
  const show = (changes: SubmittedChanges | null) => act(() => root.render(createElement(SubmittedChangesDialog, { changes, ...actions })));
  const button = (name: string) => [...host.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name);
  const press = (name: string) => act(() => button(name)!.click());
  const place = () => host.querySelector("[role=status]")!.textContent;
  const sheet = (mark: "del" | "ins") => host.querySelector(`[data-submitted-change=${mark}]`)?.innerHTML.replace(/ data-[a-z]+="[^"]*"/g, "");

  it("marks a changed phrase as one, in the font of the work, and says when the paragraph is new", () => {
    const changes = [
      { block: null, before: "Čitanje je vrlo stara navika.", after: "Čitanje je jeftina praksa.", heading: null },
      { block: null, before: "", after: "Posve novo.", heading: null },
    ];
    act(() => root.render(createElement(SubmittedChangesDialog, { changes: { kind: "ready", added: [], removed: [], label: "Predaja 1", changes }, font: "Georgia", ...actions })));
    expect(sheet("del")).toBe("Čitanje je <del>vrlo stara navika</del>.");
    expect(sheet("ins")).toBe("Čitanje je <ins>jeftina praksa</ins>.");
    expect(host.textContent).toContain("izbrisano 3 riječi");
    expect(host.querySelector<HTMLElement>("[data-submitted-change=ins]")!.style.fontFamily).toBe("Georgia");
    press("Sljedeća izmjena");
    expect(sheet("del")).toBeUndefined();
    expect(host.textContent).toContain("Ovog odlomka nije bilo.");
    expect(sheet("ins")).toBe("<ins>Posve novo.</ins>");
  });

  it("gives a change the same number on both sides and lights up its pair", () => {
    show({ kind: "ready", added: [], removed: [], label: "Predaja 1", changes: [
      { block: null, before: "Vrt je velik, tih i star.", after: "Vrt je malen, tih i vrlo zelen.", heading: null },
      { block: null, before: "Vrt je velik.", after: "Vrt je malen.", heading: null },
    ] });
    const numbers = (mark: "del" | "ins") => [...host.querySelectorAll<HTMLElement>(`[data-submitted-change=${mark}] ${mark}`)].map((el) => `${el.dataset.change} ${el.textContent}`);
    expect(numbers("del")).toEqual(["1 velik", "2 star"]);
    expect(numbers("ins")).toEqual(["1 malen", "2 vrlo zelen"]);
    expect(host.querySelector("[data-numbered]")).not.toBeNull();
    act(() => { host.querySelector("del[data-change='2']")!.dispatchEvent(new MouseEvent("pointerover", { bubbles: true })); });
    expect([...host.querySelectorAll("[data-active]")].map((el) => el.textContent)).toEqual(["star", "vrlo zelen"]);
    press("Sljedeća izmjena");
    expect(host.querySelector("[data-active]")).toBeNull();
    // A single change needs no number.
    expect(host.querySelector("[data-numbered]")).toBeNull();
  });

  it("leaves the space around a changed phrase outside its mark", () => {
    show({ kind: "ready", added: [], removed: [], label: "Predaja 1", changes: [
      { block: null, before: "Opisuje se kao vrlo jednostavna.", after: "Opisuje se kao često jednostavna.", heading: null },
    ] });
    expect(sheet("del")).toBe("Opisuje se kao <del>vrlo</del> jednostavna.");
    expect(sheet("ins")).toBe("Opisuje se kao <ins>često</ins> jednostavna.");
  });

  it("steps through the changes, wraps round, and shows the paragraph in the work", () => {
    show({ kind: "ready", added: [], removed: [], label: "Predaja 1", changes: pairChanges(before, after) });
    expect(place()).toBe("Predaja 1, izmjena 1 od 3");
    expect(sheet("del")).toBe("Vrt je <del>velik</del>.");
    expect(sheet("ins")).toBe("Vrt je <ins>malen</ins>.");
    expect(host.textContent).toContain("izbrisano 1 riječ");
    expect(host.textContent).toContain("dodano 1 riječ");
    press("Pokaži u radu");
    expect(actions.onShow.mock.calls[0]![0].id).toBe("a");
    press("Prethodna izmjena");
    expect(place()).toBe("Predaja 1, izmjena 3 od 3");
    expect(sheet("del")).toBe("<del>Ovo odlazi.</del>");
    expect(sheet("ins")).toBeUndefined();
    expect(button("Pokaži u radu")).toBeUndefined();
    expect(host.textContent).toContain("Odlomak je uklonjen.");
    press("Sljedeća izmjena");
    expect(place()).toBe("Predaja 1, izmjena 1 od 3");
  });

  it("stays on a change when the list is read again and comes back shorter", () => {
    const changes = pairChanges(before, after);
    show({ kind: "ready", added: [], removed: [], label: "Predaja 1", changes });
    press("Prethodna izmjena");
    show({ kind: "ready", added: [], removed: [], label: "Predaja 1", changes: changes.slice(0, 1) });
    expect(place()).toBe("Predaja 1, izmjena 1 od 1");
    expect(host.textContent).not.toContain("Tekst odlomaka jednak je predanoj kopiji.");
  });

  it("offers the submission before the first one, and the history when nothing changed", () => {
    show({ kind: "notice", message: "Rad još nije slan mentoru, pa nema s čim usporediti.", unsent: true });
    press("Predaja rada");
    expect(actions.onSubmit).toHaveBeenCalledOnce();
    show({ kind: "ready", added: [], removed: [], label: "Predaja 1", changes: [] });
    expect(host.textContent).toContain("Tekst odlomaka jednak je predanoj kopiji.");
    press("Povijest rada");
    expect(actions.onHistory).toHaveBeenCalledOnce();
    show({ kind: "notice", message: "Prethodno slanje nije dostupno za usporedbu." });
    expect(button("Predaja rada")).toBeUndefined();
  });
});