// @vitest-environment jsdom
// ED-FORMULA-CSP: the page policy refuses style attributes in HTML strings, so none may reach the page that way.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { offersOf, offerTex, READY_FORMULAS } from "./catalogue";
import { FormulaHtml } from "./FormulaHtml";
import { FORMULA_STYLES, paintFormula, styleAsData } from "./paint";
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

it("sets only the listed properties, whatever the markup asks for", () => {
  const root = document.createElement("div");
  paintFormula(root, '<span style="color:red;display:none;background-image:url(https://example.test/a);--x:1;height:1em"></span>');
  expect(styles(root)).toEqual(["color: red; height: 1em;"]);
});

it("lists every property KaTeX writes, in its source and in the formulas the window offers", () => {
  const written = new Set<string>();
  const source = readFileSync(createRequire(import.meta.url).resolve("katex"), "utf8");
  // `style.size` is KaTeX's own math size, not CSS.
  for (const [, name] of source.matchAll(/\.style\.([a-zA-Z]+) = /gu)) if (name !== "size") written.add(name!.replace(/[A-Z]/gu, "-$&").toLowerCase());
  expect(written.size).toBeGreaterThan(15);
  const offers = (["basic", "sums", "matrices", "science"] as const).flatMap((tab) => offersOf(tab).map(offerTex));
  const extra = [HARD, String.raw`\hat{f}+\cancel{x}+\boxed{y}+\phase{30}+\rule[1em]{1em}{1em}+\xrightarrow{a}+\undefined`];
  for (const tex of [...offers, ...READY_FORMULAS.map(([, tex]) => tex), ...extra]) {
    for (const [, style] of html(tex).matchAll(/ style="([^"]*)"/gu)) for (const part of style!.split(";")) if (part.trim()) written.add(part.split(":")[0]!.trim());
  }
  expect([...written].filter((name) => !FORMULA_STYLES.has(name))).toEqual([]);
});

it("sets the styles KaTeX writes through setAttribute too", () => {
  const root = document.createElement("div");
  for (const [tex, name] of [[String.raw`\pmb{x}`, "text-shadow"], [String.raw`\fcolorbox{red}{blue}{x}`, "background-color"]] as const) {
    paintFormula(root, html(tex));
    expect([...root.querySelectorAll<HTMLElement>("[style]")].some((el) => el.style?.getPropertyValue(name)), tex).toBe(true);
  }
});

it("never draws a row above the one before it, and keeps a space the author asked for", () => {
  const root = document.createElement("div");
  const space = (tex: string) => { paintFormula(root, html(tex)); return root.querySelector<HTMLElement>(".katex-newline")!.style.marginTop; };
  expect(space(String.raw`x\\[-20em]y`)).toBe("");
  expect(space(String.raw`x\\[2em]y`)).toBe("2em");
});
