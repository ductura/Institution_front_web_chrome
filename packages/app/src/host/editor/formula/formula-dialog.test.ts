// @vitest-environment jsdom
// WEB-V21-STEM-FORMULA-DIJALOG: the host's formula dialog (invented formulas only).
import { UiLocaleContext } from "@ductura/ui";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { READY_FORMULAS, SIGN_GROUPS, TABS, isShapeTab, offerTex, offersOf, signsOf } from "./catalogue.ts";
import { FormulaDialog, type FormulaDialogProps } from "./FormulaDialog.tsx";
import { stretchBars } from "./FormulaMath.tsx";
import { MAX_FORMULA_TEX_CODE_POINTS, MAX_INLINE_FORMULA_TEX_CODE_POINTS } from "./limits.ts";
import { formulaDialogEn } from "./messages.en.ts";
import { formulaDialogHr as t } from "./messages.hr.ts";
import { renderTex } from "./render.ts";
import { applyTemplate, hasHoles, nextHole } from "./templates.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no modal <dialog>: open/close just toggle the attribute.
HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute("open", ""); };
HTMLDialogElement.prototype.close = function close() { this.removeAttribute("open"); };

let mount: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); mount?.remove(); mount = null; root = null; });

async function render(props: Partial<FormulaDialogProps> = {}) {
  const onConfirm = props.onConfirm ?? vi.fn();
  const onClose = props.onClose ?? vi.fn();
  mount = document.createElement("div");
  document.body.append(mount);
  root = createRoot(mount);
  await act(async () => {
    root!.render(createElement(FormulaDialog, { open: true, kind: "block", onConfirm, onClose, ...props }));
  });
  return { onConfirm, onClose };
}

const field = () => document.querySelector("textarea")!;
/** The accessible name: a drawn shape on a button is hidden from it. */
const nameOf = (el: Element) => el.getAttribute("aria-label")
  ?? Array.from(el.childNodes).filter((n) => !(n instanceof Element && n.getAttribute("aria-hidden") === "true")).map((n) => n.textContent).join("");
const button = (label: string) => Array.from(document.querySelectorAll("button")).find((b) => nameOf(b) === label)!;
const source = () => document.querySelector("details")!;
const place = (key: string) => document.querySelector<HTMLInputElement>(`[data-place="${key}"]`)!;
const status = () => document.querySelector("[role=status]")?.textContent;
const preview = () => document.querySelector(`[aria-label="${t.previewLabel}"]`)!;
const typeIn = async (el: HTMLTextAreaElement | HTMLInputElement, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
};
const type = (value: string) => typeIn(field(), value);
const click = async (el: HTMLElement) => { await act(async () => { el.click(); }); };

describe("bars of a determinant and an absolute value", () => {
  it.each(["\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}", "\\left| x \\right|"])("grow with their content: %s", (tex) => {
    const html = stretchBars(renderTex(tex, true).html);
    expect(html.match(/<mo fence="true" stretchy="true">\|<\/mo>/g)).toHaveLength(2);
    expect(html).not.toContain('<mo fence="true">∣</mo>');
  });
});

describe("formula dialog", () => {
  it("the preview follows the typed text", async () => {
    await render();
    expect(preview().textContent).toBe(t.previewEmpty);
    await type("x^{2}+1");
    expect(preview().querySelector(".katex")).not.toBeNull();
    expect(preview().querySelector("annotation")?.textContent).toBe("x^{2}+1");
    await type("\\frac{a}{b}");
    expect(preview().querySelector(".mfrac")).not.toBeNull();
    await type("");
    expect(preview().textContent).toBe(t.previewEmpty);
  });

  it("a template changes the field, and confirming stays off while a blank is left", async () => {
    const { onConfirm } = await render();
    await click(button(t.templateNames.fraction));
    expect(field().value).toBe("\\frac{□}{□}");
    expect(button(t.confirm).disabled).toBe(true);
    expect(status()).toBe(t.blanks(2));
    expect(document.querySelector("[role=alert]")).toBeNull();
    await click(button(t.confirm));
    expect(onConfirm).not.toHaveBeenCalled();
    await type("\\frac{1}{2}");
    expect(button(t.confirm).disabled).toBe(false);
  });

  it("every shape is offered on its tab and renders once its fields are filled", async () => {
    await render();
    for (const tab of TABS.filter(isShapeTab)) {
      await click(button(t.tabs[tab]));
      for (const offer of offersOf(tab)) {
        if (field().value) await click(button(t.clear));
        await click(button(t.templateNames[offer.id]));
        expect(field().value).toBe(offerTex(offer));
        expect(preview().hasAttribute("data-ok"), `${offer.id} with blanks`).toBe(true);
        expect(button(t.confirm).disabled).toBe(true);
        const inputs = Array.from(document.querySelectorAll<HTMLInputElement>("[data-place]"));
        expect(document.activeElement, offer.id).toBe(inputs[0]);
        for (const input of inputs) await typeIn(input, input.dataset.place === "unit" ? "m" : "2");
        expect(button(t.confirm).disabled, offer.id).toBe(false);
      }
    }
  });

  it("every letter, sign and ready formula renders", async () => {
    await render();
    await click(button(t.tabs.signs));
    for (const group of SIGN_GROUPS) {
      expect(document.querySelector(`[role=group][aria-label="${t.signGroups[group]}"]`)).not.toBeNull();
      for (const sign of signsOf(group)) {
        if (field().value) await click(button(t.clear));
        await click(button(t.signNames[sign.id]));
        expect(field().value).toBe(sign.tex);
        expect(button(t.confirm).disabled, sign.id).toBe(false);
      }
    }
    await click(button(t.tabs.ready));
    for (const [id, tex] of READY_FORMULAS) {
      await type("");
      await click(button(t.readyNames[id]));
      expect(field().value).toBe(tex);
      expect(button(t.confirm).disabled, id).toBe(false);
    }
  }, 20_000);

  it("over the limit turns confirming off; the limit is 1000 inline and 4000 as a block", async () => {
    const { onConfirm } = await render();
    await type("x".repeat(MAX_FORMULA_TEX_CODE_POINTS));
    expect(button(t.confirm).disabled).toBe(false);
    await type("x".repeat(MAX_FORMULA_TEX_CODE_POINTS + 1));
    expect(button(t.confirm).disabled).toBe(true);
    expect(document.querySelector("[role=alert]")?.textContent).toBe(t.tooLong(MAX_FORMULA_TEX_CODE_POINTS + 1, MAX_FORMULA_TEX_CODE_POINTS));
    expect(field().value.length).toBe(MAX_FORMULA_TEX_CODE_POINTS + 1);
    await click(button(t.confirm));
    expect(onConfirm).not.toHaveBeenCalled();
    act(() => root!.unmount());
    mount!.remove();
    await render({ kind: "inline" });
    await type("x".repeat(MAX_INLINE_FORMULA_TEX_CODE_POINTS + 1));
    expect(button(t.confirm).disabled).toBe(true);
  });

  it("a broken or refused formula shows a message and keeps the text", async () => {
    const onConfirm = vi.fn(() => false);
    await render({ onConfirm });
    await type("\\frac{1}{");
    expect(button(t.confirm).disabled).toBe(true);
    expect(document.querySelector("[role=alert]")?.textContent).toBe("Nedostaje zatvorena vitičasta zagrada }. Mjesto: kraj zapisa.");
    expect(field().value).toBe("\\frac{1}{");
    await type("\\href{https://example.org}{x}");
    expect(button(t.confirm).disabled).toBe(true);
    await type("a+b");
    await click(button(t.confirm));
    expect(onConfirm).toHaveBeenCalledWith({ kind: "block", tex: "a+b" });
    expect(document.querySelector("[role=alert]")?.textContent).toBe(t.refused);
    expect(field().value).toBe("a+b");
  });

  it("confirming gives { kind, tex } for both the block and the inline dialog", async () => {
    const block = await render({ initialTex: " E=mc^{2} " });
    expect(document.querySelector("h2")?.textContent).toBe(t.title);
    await click(button(t.confirm));
    expect(block.onConfirm).toHaveBeenCalledWith({ kind: "block", tex: "E=mc^{2}" });
    act(() => root!.unmount());
    mount!.remove();
    const inline = await render({ kind: "inline", initialTex: "a_{1}" });
    expect(document.querySelector("h2")?.textContent).toBe(t.inlineTitle);
    await click(button(t.confirm));
    expect(inline.onConfirm).toHaveBeenCalledWith({ kind: "inline", tex: "a_{1}" });
  });

  it("Escape closes without a change; Cancel as well", async () => {
    const { onConfirm, onClose } = await render({ initialTex: "a+b" });
    await type("changed");
    await act(async () => {
      document.querySelector("dialog")!.dispatchEvent(new Event("cancel", { bubbles: false, cancelable: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    await click(button(t.cancel));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe("formula dialog sessions and Tab", () => {
  it("reopening with another formula starts from that formula, not the old draft", async () => {
    mount = document.createElement("div");
    document.body.append(mount);
    root = createRoot(mount);
    const draw = (props: Partial<FormulaDialogProps>) => act(async () => {
      root!.render(createElement(FormulaDialog, { open: true, kind: "block", onConfirm: () => false, onClose: () => {}, ...props }));
    });
    await draw({ initialTex: "a+b" });
    await type("edited");
    await click(button(t.confirm));
    expect(document.querySelector("[role=alert]")?.textContent).toBe(t.refused);
    await draw({ open: false, initialTex: "a+b" });
    await draw({ open: true, initialTex: "c+d" });
    expect(field().value).toBe("c+d");
    expect(document.querySelector("[role=alert]")).toBeNull();
    await draw({ open: true, initialTex: "e+f" });
    expect(field().value).toBe("e+f");
  });

  it("the English button wraps to the first blank and keeps text unchanged", async () => {
    mount = document.createElement("div");
    document.body.append(mount);
    root = createRoot(mount);
    await act(async () => {
      root!.render(createElement(UiLocaleContext.Provider, { value: "en" },
        createElement(FormulaDialog, { open: true, kind: "inline", initialTex: "□+□", onConfirm: () => {}, onClose: () => {} })));
    });
    field().setSelectionRange(2, 3);
    await click(button("Next blank"));
    expect(document.activeElement).toBe(field());
    expect([field().selectionStart, field().selectionEnd]).toEqual([0, 1]);
    expect(field().value).toBe("□+□");
    await type("a+b");
    expect(button("Next blank")).toBeUndefined();
    expect(button("Close")).toBeTruthy();
    expect(button(formulaDialogEn.confirm).disabled).toBe(false);
  });

  it("Tab on a blank selects it and keeps the focus in the field", async () => {
    await render();
    await click(button(t.templateNames.fraction));
    field().focus();
    field().setSelectionRange(0, 0);
    const tab = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    await act(async () => { field().dispatchEvent(tab); });
    expect(tab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(field());
    expect([field().selectionStart, field().selectionEnd]).toEqual([6, 7]);
  });
});

describe("fields and settings of a part", () => {
  it("a field writes into the formula, and an unfinished brace does not lose the fields", async () => {
    await render();
    await click(button(t.templateNames.fraction));
    await typeIn(place("num"), "x^{");
    expect(field().value).toBe("\\frac{x^{}{□}");
    await typeIn(place("num"), "x^{2}");
    await typeIn(place("den"), "3");
    expect(field().value).toBe("\\frac{x^{2}}{3}");
    expect(status()).toBe("");
  });

  it("a shape goes into the field being filled in, and the parts lead back out", async () => {
    await render();
    await click(button(t.templateNames.fraction));
    await click(button(t.templateNames.root));
    expect(field().value).toBe("\\frac{\\sqrt{□}}{□}");
    expect(document.activeElement).toBe(place("body"));
    await typeIn(place("body"), "a");
    await click(button(t.nextBlank));
    expect(document.activeElement).toBe(place("den"));
    expect(place("num").value).toBe("\\sqrt{a}");
    await click(button(`2. ${t.shapeNames.root.toLowerCase()}`));
    expect(place("body").value).toBe("a");
  });

  it("settings change the shape, keep what is written and remember a hidden field", async () => {
    await render();
    await click(button(t.tabs.matrices));
    await click(button(t.templateNames.matrix));
    await typeIn(place("1x1"), "7");
    await typeIn(place("1x2"), "8");
    await click(button(t.controls.fewer(t.controls.cols)));
    expect(field().value).toBe("\\begin{pmatrix} 7 \\\\ □ \\end{pmatrix}");
    await click(button(t.controls.more(t.controls.cols)));
    expect(field().value).toBe("\\begin{pmatrix} 7 & 8 \\\\ □ & □ \\end{pmatrix}");
  });

  it("undo takes back a step, typing in one place counts as one", async () => {
    await render();
    await click(button(t.templateNames.fraction));
    await typeIn(place("num"), "a");
    await typeIn(place("num"), "ab");
    await click(button(t.undo));
    expect(field().value).toBe("\\frac{□}{□}");
    await click(button(t.undo));
    expect(field().value).toBe("");
    // Nothing is left to take back: the buttons go away and the focus stays in the dialog.
    expect(button(t.undo)).toBeUndefined();
    expect(document.activeElement).toBe(button(t.tabs.basic));
  });

  it("after undo the next sign goes into the part that is shown, and the last undo keeps the focus", async () => {
    await render({ initialTex: "\\frac{a}{b}" });
    await click(button(t.tabs.signs));
    await act(async () => { place("den").focus(); });
    await click(button(t.signNames.pm));
    await act(async () => { button(t.undo).focus(); });
    await click(button(t.undo));
    expect(field().value).toBe("\\frac{a}{b}");
    expect(button(t.undo).disabled).toBe(true);
    expect(document.activeElement?.closest("[data-shape-fields]")).not.toBeNull();
    await click(button(t.signNames.pm));
    expect(field().value).toMatch(/^\\frac\{.*\\pm.*\}$/);
    await typeIn(place("num"), "c");
    await click(button(t.undo));
    await click(button(t.signNames.pm));
    expect(place("num").value).toContain("\\pm");
  });

  it("the last step of a size keeps the focus and does nothing more", async () => {
    await render({ initialTex: "\\begin{pmatrix} 1 & 2 \\end{pmatrix}" });
    const fewer = button(t.controls.fewer(t.controls.cols));
    fewer.focus();
    await click(fewer);
    expect(fewer.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(fewer);
    const before = field().value;
    await click(fewer);
    expect(field().value).toBe(before);
  });

  it("a formula with an empty place can still be changed and saved", async () => {
    await render({ initialTex: "{}^{2}" });
    await typeIn(place("sup"), "3");
    expect(field().value).toBe("{}^{3}");
    expect(button(t.confirm).disabled).toBe(false);
  });

  it("per cent is drawn before the number is written", async () => {
    await render({ initialTex: "\\SI{□}{m}" });
    await click(button("%"));
    expect(document.body.textContent).not.toContain(t.broken);
    await typeIn(place("number"), "5");
    expect(button(t.confirm).disabled).toBe(false);
  });

  it("continuing after a part writes behind it", async () => {
    await render();
    await click(button(t.templateNames.fraction));
    await click(button(t.continueAfter));
    await click(button(t.tabs.signs));
    await click(button(t.signNames.pm));
    expect(field().value).toBe("\\frac{□}{□}\\pm ");
  });

  it("only a new formula offers its place; a calculation cannot go into a sentence", async () => {
    const { onConfirm } = await render({ canChoosePlace: true, initialTex: "" });
    await type("\\begin{align*} F &= 1 \\end{align*}");
    const inline = Array.from(document.querySelectorAll<HTMLInputElement>("[type=radio]"))[1]!;
    await click(inline);
    expect(document.querySelector("[role=alert]")?.textContent).toBe(t.blockOnly);
    expect(button(t.confirm).disabled).toBe(true);
    await type("a");
    await click(button(t.confirm));
    expect(onConfirm).toHaveBeenCalledWith({ kind: "inline", tex: "a" });
    act(() => root!.unmount());
    mount!.remove();
    await render({ initialTex: "a" });
    expect(document.querySelector("[type=radio]")).toBeNull();
  });

  it("an empty dialog shows the drawing and the tiles, with the text closed", async () => {
    await render();
    expect(source().open).toBe(false);
    expect(button(t.undo)).toBeUndefined();
    expect(button(t.clear)).toBeUndefined();
    expect(document.querySelector("[data-place]")).toBeNull();
    expect(document.querySelector("[data-formula-into]")).toBeNull();
  });

  it("the fields come before the tiles, and a line says where a tile goes", async () => {
    await render();
    await click(button(t.templateNames.fraction));
    expect(source().open).toBe(false);
    const tabs = document.querySelector("[role=tablist]")!;
    expect(place("num").compareDocumentPosition(tabs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tabs.compareDocumentPosition(source()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const into = () => document.querySelector("[data-formula-into]")!.textContent;
    expect(into()).toBe(t.intoField(t.fields.fraction!.num!.label));
    await act(async () => { place("den").focus(); });
    expect(into()).toBe(t.intoField(t.fields.fraction!.den!.label));
    await click(button(t.continueAfter));
    expect(into()).toBe(t.intoFormula);
  });

  it("the text opens when no field can reach the formula, and whenever it takes the focus", async () => {
    await render();
    await click(button(t.templateNames.fraction));
    await click(button(t.continueAfter));
    expect(source().open).toBe(true);
    expect(document.activeElement).toBe(field());
    act(() => root!.unmount());
    mount!.remove();
    for (const initialTex of ["a+b", "\\frac{1}{"]) {
      await render({ initialTex });
      expect(source().open, initialTex).toBe(true);
      expect(document.activeElement, initialTex).toBe(field());
      act(() => root!.unmount());
      mount!.remove();
    }
    await render({ initialTex: "\\frac{1}{2}" });
    expect(source().open).toBe(false);
    expect(document.activeElement).toBe(place("num"));
  });

  it("a longer formula opens on its parts", async () => {
    await render({ initialTex: "x+\\frac{1}{2}" });
    expect(source().open).toBe(false);
    expect(document.activeElement).toBe(button(`1. ${t.shapeNames.fraction.toLowerCase()}`));
  });

  it("chemistry opens under its own name, on its tab, with the example selected", async () => {
    await render({ kind: "inline", initialTex: "\\ce{H2SO4}", canChoosePlace: true });
    expect(document.querySelector("h2")!.textContent).toBe(t.chemTitle);
    expect(button(t.tabs.science).getAttribute("aria-selected")).toBe("true");
    const first = document.querySelector<HTMLInputElement>("[data-place]")!;
    expect(document.activeElement).toBe(first);
    expect([first.selectionStart, first.selectionEnd]).toEqual([0, first.value.length]);
  });

  it("the arrows move between tabs", async () => {
    await render();
    const first = button(t.tabs.basic);
    expect(document.activeElement).toBe(first);
    await act(async () => { first.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true })); });
    expect(document.activeElement).toBe(button(t.tabs.sums));
    expect(button(t.tabs.sums).getAttribute("aria-selected")).toBe("true");
  });

  it("both languages name the same things", () => {
    const keys = (o: object): string[] => Object.entries(o).flatMap(([k, v]) => v && typeof v === "object" ? keys(v).map((x) => `${k}.${x}`) : [k]).sort();
    expect(keys(formulaDialogEn)).toEqual(keys(t));
  });
});

describe("templates", () => {
  it("finds blanks, wraps round, and a selection fills the first blank", () => {
    expect(hasHoles("a")).toBe(false);
    expect(nextHole("□+□", 1)).toBe(2);
    expect(nextHole("□+□", 3)).toBe(0);
    expect(nextHole("abc", 0)).toBe(-1);
    expect(applyTemplate("xy", 0, 2, "\\sqrt{□}")).toEqual({ tex: "\\sqrt{xy}", caret: 9, caretEnd: 9 });
    expect(applyTemplate("", 0, 0, "\\frac{□}{□}")).toEqual({ tex: "\\frac{□}{□}", caret: 6, caretEnd: 7 });
    expect(applyTemplate("ab", 99, 120, "c")).toEqual({ tex: "abc", caret: 3, caretEnd: 3 });
  });
});

it("shows a dimension hint without blocking insertion and clears it when the units change", async () => {
  const mismatch = "\\SI{2}{m} + \\SI{5}{s}";
  const { onConfirm } = await render({ initialTex: mismatch });
  const hint = () => document.querySelector("[data-formula-dimensions]");
  expect(hint()?.textContent).toBe(t.dimensions.sum);
  expect(document.querySelector("[role=alert]")).toBeNull();
  expect(button(t.confirm).disabled).toBe(false);
  await click(button(t.confirm));
  expect(onConfirm).toHaveBeenCalledWith({ kind: "block", tex: mismatch });
  await type("\\SI{2}{m} = \\SI{5}{s}");
  expect(hint()?.textContent).toBe(t.dimensions.equality);
  await type("\\SI{2}{m} = \\SI{5}{cm}");
  expect(hint()).toBeNull();
  await type(mismatch + " + x");
  expect(hint()).toBeNull();
});

// ED-POB-45: the drawn formula is a way into the fields.
describe("formula dialog: clicking a part of the formula", () => {
  const nested = "\\sqrt{\\frac{{x}_{□}}{2}}";
  const spot = (text: string) => Array.from(preview().querySelectorAll<HTMLElement>("math [data-formula-place]")).filter((m) => m.textContent === text).at(-1)!;
  const press = async (el: Element, key: string) => {
    const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    await act(async () => { el.dispatchEvent(event); });
    return event;
  };
  /** A MathML element of jsdom has no click() of its own. */
  const tap = async (el: Element) => { await act(async () => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); }); };
  const where = () => document.querySelector("[data-formula-where]")!.textContent;

  it("opens the innermost field, says where it is and leaves the text alone", async () => {
    const { onConfirm } = await render({ initialTex: "\\sqrt{\\frac{{x}_{i}}{2}}" });
    await tap(spot("i"));
    expect(document.activeElement).toBe(place("sub"));
    expect(where()).toBe("indeks (dolje)");
    await tap(spot("2"));
    expect(document.activeElement).toBe(place("den"));
    expect(spot("2").hasAttribute("data-active")).toBe(true);
    expect(preview().querySelector("[mathcolor]")).toBeNull();
    expect(preview().querySelector("annotation")?.textContent).toBe("\\sqrt{\\frac{{x}_{i}}{2}}");
    await click(button(t.confirm));
    expect(onConfirm).toHaveBeenCalledWith({ kind: "block", tex: "\\sqrt{\\frac{{x}_{i}}{2}}" });
  });

  it("opens a blank from the keyboard, and Escape goes back to the drawing without closing", async () => {
    const { onClose } = await render({ initialTex: nested });
    await press(preview(), "Enter");
    expect(document.activeElement).toBe(place("sub"));
    expect(where()).toBe("indeks (dolje), prazno");
    expect((await press(place("sub"), "Escape")).defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(preview());
    expect(onClose).not.toHaveBeenCalled();
  });

  it("Tab goes to the next blank across parts; with one blank left it is an ordinary Tab", async () => {
    await render({ initialTex: "\\frac{□}{\\sqrt{□}}" });
    await press(preview(), "Enter");
    await press(place("num"), "Tab");
    expect(document.activeElement).toBe(place("body"));
    expect(where()).toBe("pod korijenom, prazno");
    await typeIn(place("body"), "x");
    await press(place("body"), "Tab");
    expect(document.activeElement).toBe(place("num"));
  });

  it("chemistry and text the fields cannot show stay unmarked", async () => {
    await render({ initialTex: "\\ce{H2O}" });
    expect(preview().querySelector("[data-formula-place]")).toBeNull();
    expect(preview().querySelector(".katex")).not.toBeNull();
  });
});
