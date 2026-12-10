// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { pinY } from "./How";
import { INSTITUTIONS_STILL } from "./institutionsStill";
import { Landing } from "./Landing";
import { OPENING_GOAL_PERCENT } from "./Preview";

// QA-JAVNA-CSP: the page policy is style-src 'self', so the browser refuses every
// style attribute in the markup, in an innerHTML string or through setAttribute.
// Fixed values are classes in the CSS modules; values known only at run time go
// through the CSSOM (element.style), which the policy allows.
const read = (file: string) => readFileSync(join(import.meta.dirname, file), "utf8");
const sources = readdirSync(import.meta.dirname).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));

describe("the landing under the page policy (QA-JAVNA-CSP)", () => {
  it("renders on the server with no style attribute and no style element", () => {
    const html = renderToStaticMarkup(createElement(Landing, { base: "" }));
    expect(html.length).toBeGreaterThan(1000);
    expect(html).not.toMatch(/\sstyle=/i);
    expect(html).not.toMatch(/<style[\s>]/i);
  });

  it("writes no style attribute in JSX, an HTML string or setAttribute", () => {
    expect(sources.length).toBeGreaterThan(10);
    for (const file of sources) {
      const text = read(file);
      expect(text, file).not.toMatch(/\bstyle=/);
      expect(text, file).not.toMatch(/setAttribute\(\s*["'`]style["'`]/);
    }
  });

  it("the goal bar's opening fill in the CSS is the share of the opening words", () => {
    const width = /\.goalBar \.goalStart \{\s*width: ([\d.]+)%;/.exec(read("Preview.module.css"))?.[1];
    expect(Number(width)).toBe(OPENING_GOAL_PERCENT);
  });

  it("the static plans' label size in the CSS is the generated one", () => {
    const css = read("Institutions.module.css");
    for (const k of ["wide", "narrow"] as const) {
      const fs = new RegExp(String.raw`\.plan \.still\.${k} \{\s*--u-fs: ([\d.]+px);`).exec(css)?.[1];
      expect(fs, k).toBe(INSTITUTIONS_STILL[k].fs);
    }
  });

  it("each language's pin heights in the CSS are the model's", () => {
    const css = read("How.module.css");
    const inCss = (sel: string) => Number(new RegExp(String.raw`${sel} \{\s*--x: [\d.]+;\s*--y: ([\d.]+);`).exec(css)?.[1]);
    const inCssY = (sel: string) => Number(new RegExp(String.raw`${sel} \{\s*--y: ([\d.]+);`).exec(css)?.[1]);
    expect([1, 2, 3, 4, 5].map((k) => inCss(String.raw`\.at${k}`))).toEqual(pinY("hr"));
    expect([1, 2, 3, 4, 5].map((k) => inCssY(String.raw`\.pin\.en${k}`))).toEqual(pinY("en"));
  });
});
