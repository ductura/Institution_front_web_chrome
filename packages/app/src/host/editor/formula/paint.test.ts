// @vitest-environment jsdom
// ED-FORMULA-CSP: the page policy refuses style attributes in HTML strings, so none may reach the page that way.
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { FormulaHtml } from "./FormulaHtml";
import { paintFormula, styleAsData } from "./paint";
import { renderTex } from "./render";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const HARD = String.raw`\frac{a_1}{b}+\sqrt{c}+\overbrace{x}^{n}+\pmb{y}+\fcolorbox{red}{white}{z}`;
const html = (tex: string) => renderTex(tex, true).html;
const styles = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>("[style]")].filter((el) => el.style).map((el) => el.style.cssText);
/** The styles as KaTeX meant them, in document order; jsdom gives MathML elements no style object. */
const meant = (markup: string) => styles(new DOMParser().parseFromString(markup, "text/html"));

it("leaves no style attribute in the markup and keeps written text as it was", () => {
  expect(html(HARD)).toContain(' style="');
  expect(styleAsData(html(HARD))).not.toMatch(/\sstyle=/);
  const quoted = html(String.raw`\text{a style="b"}`);
  const root = document.createElement("div");
  paintFormula(root, quoted);
  expect(root.querySelector("annotation")!.textContent).toBe(String.raw`\text{a style="b"}`);
});

it("draws every style KaTeX asked for, in the sheet and in React, also after the formula changes", () => {
  const root = document.createElement("div");
  paintFormula(root, html(HARD));
  expect(meant(html(HARD)).length).toBeGreaterThan(10);
  expect(styles(root)).toEqual(meant(html(HARD)));
  expect(root.querySelector("[data-style]")).toBeNull();

  const host = document.createElement("div");
  const react = createRoot(host);
  for (const tex of ["x^2", HARD]) {
    act(() => react.render(createElement(FormulaHtml, { html: html(tex) })));
    expect(styles(host)).toEqual(meant(html(tex)));
  }
  act(() => react.render(createElement(FormulaHtml, { html: html(HARD), title: "again" })));
  expect(styles(host)).toEqual(meant(html(HARD)));
  act(() => react.unmount());
});

it("writes no style attribute on the server either", () => {
  expect(renderToStaticMarkup(createElement(FormulaHtml, { html: html(HARD) }))).not.toMatch(/\sstyle=/);
});
