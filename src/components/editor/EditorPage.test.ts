import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import EditorPage from "./EditorPage";

// WEB-14b: the toolbar sits above the sheet, outside it; without one the page
// renders as in WEB-14 part 1. Invented course and title.
const page = (toolbar?: string) =>
  renderToStaticMarkup(
    createElement(EditorPage, {
      course: "Izmišljeni seminar",
      title: "Izmišljeni rad",
      status: createElement("footer", null, "traka"),
      toolbar,
      children: createElement("p", null, "list"),
    }),
  );

describe("EditorPage", () => {
  it("puts the toolbar before the sheet, outside the article", () => {
    const html = page("alati");
    expect(html.indexOf("alati")).toBeLessThan(html.indexOf("<article"));
    expect(html.slice(html.indexOf("<article"))).not.toContain("alati");
  });

  it("shows a real assignment cover while Start is still available and the editor is absent", () => {
    const html = renderToStaticMarkup(createElement(EditorPage, {
      course: "Kolegij",
      title: "Naslov zadatka",
      status: null,
      studentPreview: { kind: "Seminar", author: "Student A", institution: "Fakultet", course: "Kolegij" },
      children: createElement("button", null, "Započni rad"),
    }));
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain("Seminar");
    expect(html).toContain("Student A");
    expect(html).toContain("Fakultet");
    expect(html.indexOf("Naslov zadatka")).toBeLessThan(html.indexOf("Započni rad"));
    expect(html).not.toContain("contenteditable");
  });

  it("keeps the sheet and the status bar without a toolbar", () => {
    const html = page();
    expect(html).toContain("<article");
    expect(html).toContain("Izmišljeni rad");
    expect(html).toContain("traka");
  });
});
