// ED-POB-113, ED-POB-114.b: the teacher's view puts the color around the line, so a line "as the text" has its color.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { Run } from "./V4Blocks";

const red = { type: "textColor", color: "red" } as const;
const html = (marks: Parameters<typeof Run>[0]["node"]["marks"]) => renderToStaticMarkup(createElement(Run, { node: { text: "x", marks } }));

describe("colored text with a line under it", () => {
  it("draws both the plain and the styled line inside the colored element", () => {
    expect(html(["underline", red])).toMatch(/^<span style="color:[^"]+"><u>x<\/u><\/span>$/u);
    expect(html([{ type: "underlineStyle", style: "double" }, red])).toMatch(/^<span style="color:[^"]+"><span style="text-decoration-line:underline;text-decoration-style:double[^"]*">x<\/span><\/span>$/u);
  });
});
