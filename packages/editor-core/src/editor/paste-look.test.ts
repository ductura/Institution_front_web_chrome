// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { pastedLook } from "./paste-look";

const body = (html: string) => {
  const page = new DOMParser().parseFromString(pastedLook(html), "text/html").body;
  return page.innerHTML;
};
const google = (inside: string) => `<b style="font-weight:normal" id="docs-internal-guid-0">${inside}</b>`;

describe("the look of a pasted passage, said with elements", () => {
  it("drops Google's wrapper and keeps what each span says", () => {
    expect(body(google('<p><span style="font-weight:400">a </span><span style="font-weight:700">b </span><span style="font-style:italic">c</span></p>')))
      .toBe('<p><span style="font-weight:400">a </span><span style="font-weight:700"><strong>b </strong></span><span style="font-style:italic"><em>c</em></span></p>');
  });

  it("takes bold and italic off where the style inside them says so", () => {
    expect(body('<b>a <span style="font-weight:normal">b</span></b> <i><span style="font-style:normal">c</span></i>'))
      .toBe('<strong>a </strong><span style="font-weight:normal">b</span> <span style="font-style:normal">c</span>');
  });

  it.each([
    '<h1 style="font-weight:700">a</h1>',
    '<h2><span style="font-weight:700">a </span><span style="font-weight:bold">b</span></h2>',
    google('<h1><span style="font-weight:400">a</span></h1>'),
    google('<h2><span style="font-weight:700">a</span></h2>'),
  ])("marks no bold on a heading for the heading's own look: %s", (html) => {
    expect(body(html)).not.toContain("<strong>");
  });

  it("keeps the bold part of a heading that is not bold, and a b element in one", () => {
    expect(body('<h2>a <span style="font-weight:700">b</span></h2>')).toBe('<h2>a <span style="font-weight:700"><strong>b</strong></span></h2>');
    expect(body('<h2 style="font-weight:700"><b>a</b> c</h2>')).toBe('<h2 style="font-weight:700"><strong>a</strong> c</h2>');
  });

  it("says strikethrough and raised letters with elements", () => {
    expect(body('<span style="text-decoration:line-through">a</span><span style="vertical-align:super">2</span><span style="vertical-align:sub">3</span>'))
      .toBe('<span style="text-decoration:line-through"><s>a</s></span><span style="vertical-align:super"><sup>2</sup></span><span style="vertical-align:sub"><sub>3</sub></span>');
  });

  it("keeps every character, and leaves a table and code as they are", () => {
    const html = google('<p><span style="font-weight:700">A  b\u00a0c</span></p>\n<table><tr><td><b>x</b></td></tr></table><pre><i>y</i></pre>');
    const before = new DOMParser().parseFromString(html, "text/html").body.textContent;
    const after = new DOMParser().parseFromString(pastedLook(html), "text/html").body;
    expect(after.textContent).toBe(before);
    expect(after.querySelector("td")!.innerHTML).toBe("<b>x</b>");
    expect(after.querySelector("pre")!.innerHTML).toBe("<i>y</i>");
  });

  it.each([
    "<p><b>a</b> <i>b</i></p>",
    '<p style="margin:0"><b>a</b></p>',
    '<p data-pm-slice="1 1 []"><mark style="background-color:#ffff00">a</mark><b style="font-weight:normal">b</b></p>',
  ])("leaves a page whose style says nothing new, and the editor's own copy, as they came: %s", (html) => {
    expect(pastedLook(html)).toBe(html);
  });
});

describe("what only a Google document says by style", () => {
  const under = '<p style="text-align: center;"><span style="text-decoration:underline">a</span><a href="https://primjer.hr/"><span style="text-decoration:underline">b</span></a></p>';

  it("marks the underline, not of a link, and the paragraph's alignment", () => {
    expect(body(google(under))).toBe('<p style="text-align: center;" data-align="center"><span style="text-decoration:underline"><u data-carried="">a</u></span><a href="https://primjer.hr/"><span style="text-decoration:underline">b</span></a></p>');
  });

  it("says neither for another page", () => {
    expect(pastedLook(under)).toBe(under);
  });

  it("holds apart the spaces the parser would drop or join, and only those", () => {
    const span = (text: string) => `<span style="white-space:pre-wrap">${text}</span>`;
    const held = body(google(`<p>${span(" a  b c ")}${span(" d ")}</p><p>${span("e f")}</p>`));
    const text = new DOMParser().parseFromString(held, "text/html").body.textContent!;
    expect(text).toBe("\uFDD0a\uFDD0\uFDD0b c\uFDD0\uFDD0d\uFDD0e f");
  });
});
