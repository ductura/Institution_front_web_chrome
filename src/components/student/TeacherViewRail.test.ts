import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { TeacherViewRail } from "./TeacherViewRail";

// Invented data only.
const html = (rows: { key: string; label: string; href: string }[]) => renderToStaticMarkup(createElement(TeacherViewRail, {
  heading: "Zadatak A", sub: "Kolegij A", chaptersLabel: "Struktura rada", emptyLabel: "Nema naslova", navLabel: "Struktura",
  chapters: [{ id: "h1", number: "1", title: "Uvod", level: 1 }], rows, onJump: () => undefined,
  foot: { key: "back", label: "Natrag na rad", href: "/rad" },
}));

describe("NAST-1 the preview's rail (package mentor mode)", () => {
  it("has the title, the structure, the links and the way back", () => {
    const out = html([{ key: "replay", label: "Reprodukcija", href: "/r" }]);
    expect(out).toContain("Zadatak A");
    expect(out).toContain("Uvod");
    expect(out).toContain('href="/r"');
    expect(out).toContain("Natrag na rad");
  });
  it("offers no teacher action or private note, and no middle dot", () => {
    const out = html([]);
    expect(out).not.toMatch(/Bilješke mentora|Komentar|Zapisnik/);
    expect(out).not.toContain("·");
    expect(out).not.toContain("<ul");
  });
});
