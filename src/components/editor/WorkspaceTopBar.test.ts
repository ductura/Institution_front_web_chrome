import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { messagesHr as t } from "@/lib/i18n/messages.hr";

import EditorPage from "./EditorPage";
import { dueState, TopBarCenterSlot, WorkSubmitEntryView, WorkspaceTopBarView } from "./WorkspaceTopBar";

// WEB-23 (S: E-7): the top bar of the workspace. Invented assignment.
const ID = "00000000-0000-4000-8000-000000000023";
const bar = (online: boolean, theme: "light" | "dark" = "light") =>
  renderToStaticMarkup(
    createElement(WorkspaceTopBarView, { assignmentId: ID, title: "Izmišljeni rad", online, theme, onTheme: () => {} }),
  );

describe("WorkspaceTopBarView", () => {
  it("links back to the assignments and on to the submission screen", () => {
    const html = bar(true);
    expect(html).toContain('href="/student/moji-zadaci"');
    expect(html).toContain(t.workspace.backToAssignments);
    expect(html).toContain("Izmišljeni rad");
    expect(html).toContain(`href="/student/radni-prostor/${ID}/predaja"`);
    expect(html).toContain(t.workspace.submitWork);
    expect(html).not.toContain(t.workspace.submitOffline);
  });

  it("leads the mark to Moji zadaci under the base the app is served under (EDI-R02)", () => {
    const under = (base?: string) =>
      renderToStaticMarkup(createElement(WorkspaceTopBarView, { assignmentId: ID, base, title: "Izmišljeni rad", online: true, theme: "dark", onTheme: () => {} }));
    expect(under("/aplikacija")).toContain('href="/aplikacija/student/moji-zadaci"');
    expect(under("/aplikacija")).toContain('href="/aplikacija/student/moji-zadaci"');
    expect(under("/aplikacija")).not.toContain('href="/student/moji-zadaci"');
    expect(under()).toContain('href="/student/moji-zadaci"');
  });

  it("keeps Predaja rada under the same base (ED-81, NF2-P23)", () => {
    const under = (base?: string) =>
      renderToStaticMarkup(createElement(WorkspaceTopBarView, { assignmentId: ID, base, title: "Izmišljeni rad", online: true, theme: "dark", onTheme: () => {} }));
    expect(under("/aplikacija")).toContain(`href="/aplikacija/student/radni-prostor/${ID}/predaja"`);
    expect(under()).toContain(`href="/student/radni-prostor/${ID}/predaja"`);
  });

  it("disables Predaja rada without a network and says why", () => {
    const html = bar(false);
    expect(html).not.toContain("/predaja");
    expect(html).toMatch(/<button[^>]*disabled[^>]*aria-describedby="radni-prostor-bez-mreze"/);
    expect(html).toContain(`id="radni-prostor-bez-mreze"`);
    expect(html).toContain(t.workspace.submitOffline);
  });

  it("has one sheet switch that names the sheet shown and is pressed while it is dark (nf2.js headerPaint)", () => {
    // Prototype: "Tamni list" while the sheet is dark (pressed), "Bijeli list" while it is white.
    // ED-DIZ (gornja traka): a sun or moon icon (hidden from screen readers) before the word, which stays the name.
    const light = bar(true, "light");
    expect(light).toMatch(new RegExp(`aria-pressed="false"[^>]*><svg[^>]*aria-hidden="true"[\\s\\S]*?</svg><span[^>]*>${t.workspace.sheetThemeLight}</span></button>`));
    const dark = bar(true, "dark");
    expect(dark).toMatch(new RegExp(`aria-pressed="true"[^>]*><svg[^>]*aria-hidden="true"[\\s\\S]*?</svg><span[^>]*>${t.workspace.sheetThemeDark}</span></button>`));
    expect(dark.match(/aria-pressed/g)).toHaveLength(1);
  });

  it("shows the course line and hides Predaja rada on a read only work", () => {
    const html = renderToStaticMarkup(
      createElement(WorkspaceTopBarView, {
        // Design alignment 27. 11. 2026. (S-07, text 2): parts joined by a comma, full date.
        assignmentId: ID, title: "Izmišljeni rad", subtitle: "Izmišljeni kolegij, Esej, rok 8. studenoga 2026. u 23:59",
        readOnly: true, online: true, theme: "dark", onTheme: () => {},
      }),
    );
    expect(html).toContain('title="Izmišljeni kolegij, Esej, rok 8. studenoga 2026. u 23:59"');
    // ED-DIZ: the deadline's date is set apart; the line reads the same.
    expect(html).toMatch(/>Izmišljeni kolegij, Esej, rok <b[^>]*>8\. studenoga 2026\. u 23:59<\/b><\/span>/);
    expect(html).not.toContain(t.workspace.submitWork);
  });

  it("shows the status bar's save chip as a dot after the title, hidden from screen readers (ED-DIZ)", () => {
    const html = renderToStaticMarkup(createElement(WorkspaceTopBarView, {
      assignmentId: ID, title: "Izmišljeni rad", online: true, theme: "light", onTheme: () => {}, saved: { text: "Spremljeno", dot: "ok" },
    }));
    expect(html).toMatch(/data-save-dot="ok" title="Spremljeno" aria-hidden="true">.*data-label="Spremljeno"/);
    expect(html).not.toContain(">Spremljeno<");
    expect(bar(true)).not.toContain("data-save-dot=");
  });
});

describe("the bar's order (nf2.js header())", () => {
  it("keeps the sheet switch and Predaja rada also when `compact` is passed: the prototype's bar has both", () => {
    const html = renderToStaticMarkup(createElement(WorkspaceTopBarView, { assignmentId: ID, title: "Izmišljeni rad", compact: true, online: true, theme: "light", onTheme: () => {} }));
    expect(html).toContain("Izmišljeni rad");
    expect(html).toContain(t.workspace.submitWork);
    expect(html.indexOf(t.workspace.sheetThemeLight)).toBeLessThan(html.indexOf(`>${t.workspace.submitWork.split(" ")[0]}<`));
  });
  it("shows the count and the note beside Predaja rada", () => {
    const html = renderToStaticMarkup(createElement(WorkspaceTopBarView, { assignmentId: ID, title: "x", online: true, theme: "light", onTheme: () => {}, before: 1 }));
    expect(html).toContain("1 stvar prije predaje");
  });
  it("gives Predaja rada to the panel, with the base and the offline reason", () => {
    const entry = (p: Record<string, unknown>) => renderToStaticMarkup(createElement(WorkSubmitEntryView, { assignmentId: ID, online: true, ...p }));
    expect(entry({ base: "/aplikacija" })).toContain(`href="/aplikacija/student/radni-prostor/${ID}/predaja"`);
    expect(entry({ online: false })).toContain(t.workspace.submitOffline);
    expect(entry({ readOnly: true })).toBe("");
  });
});

describe("EditorPage with a top bar", () => {
  it("puts the top bar in place of the course line and themes the sheet", () => {
    const html = renderToStaticMarkup(
      createElement(EditorPage, {
        course: "Izmišljeni seminar",
        title: "Izmišljeni rad",
        status: createElement("footer", null, "traka"),
        topBar: createElement("header", null, "gornja traka"),
        children: createElement("p", null, "list"),
      }),
    );
    expect(html).toContain("gornja traka");
    expect(html).not.toContain("Izmišljeni seminar / Izmišljeni rad");
    expect(html).toMatch(/<article class="sheet [^"]*" data-sheet-theme="light"/);
  });
});

// ED-TRAKA-GORE (Daniel 12. 12.): one calm top bar with the tools in its middle and the whole deadline in one place.
describe("the one top bar", () => {
  const DUE = "2027-01-31T22:59:00.000Z";
  const one = (now: number) =>
    renderToStaticMarkup(
      createElement(TopBarCenterSlot.Provider, { value: createElement("div", { "data-tools": "" }, "alati") },
        createElement(WorkspaceTopBarView, { assignmentId: ID, title: "Izmišljeni rad", context: "Izmišljeni kolegij, Esej", dueAt: DUE, now, online: true, theme: "dark", onTheme: () => {} })),
    );

  it("pairs the Ductura mark with the named link back to assignments", () => {
    const html = one(Date.parse("2027-01-01T10:00:00Z"));
    expect(html).toMatch(/<a[^>]*href="\/student\/moji-zadaci"[^>]*aria-label="Ductura: [^"]+"[^>]*><svg[^>]*viewBox="0 0 120 120"[^>]*aria-hidden="true"/);
    expect(html).toContain(">Ductura</span></a>");
  });

  it("puts the tools in the middle, keeps Fokus out of the bar (package), and leaves the view tools to the menus", () => {
    const html = one(Date.parse("2027-01-01T10:00:00Z"));
    expect(html).toContain("data-one-bar");
    expect(html).toContain('<div data-tools="">alati</div>');
    expect(html).not.toContain('data-tool-bar="focus"');
    expect(html).toContain("Predaj rad");
    expect(html).not.toContain(t.workspace.sheetThemeLight);
  });

  it("has no save dot beside the title (Daniel 12. 12.): the status line says how the work is saved", () => {
    const html = renderToStaticMarkup(
      createElement(TopBarCenterSlot.Provider, { value: createElement("div", null, "alati") },
        createElement(WorkspaceTopBarView, { assignmentId: ID, title: "Izmišljeni rad", online: true, theme: "dark", onTheme: () => {}, saved: { text: "Spremljeno", dot: "ok" } })),
    );
    expect(html).toContain("data-one-bar");
    expect(html).not.toContain("data-save-dot=");
  });

  it("puts the count on the Provjera tab, the send icon on Predaj rad and the short save word with the whole one as its name (STUD-3)", () => {
    const html = renderToStaticMarkup(
      createElement(TopBarCenterSlot.Provider, { value: createElement("div", null) },
        createElement(WorkspaceTopBarView, { assignmentId: ID, title: "x", online: true, theme: "light", onTheme: () => {}, before: 2, saved: { text: "Spremljeno na uređaju", dot: "ok" } })),
    );
    // Round 7: no visible badge (the package has none); the count is in the tab's name and title.
    expect(html).not.toMatch(/Provjera<b/);
    expect(html).toMatch(/<button[^>]*aria-label="Provjera: [^"]*"[^>]*title="Provjera: [^"]*"/);
    expect(html).not.toContain("data-count=");
    expect(html).toMatch(/<a[^>]*aria-label="Predaj rad: [^"]*"[^>]*><svg/);
    expect(html).toContain('aria-label="Spremljeno na uređaju"');
    expect(html).toContain('aria-hidden="true">Spremljeno</span>');
  });

  it("says the whole deadline, and says it once it is near or past", () => {
    expect(one(Date.parse("2027-01-01T10:00:00Z"))).toContain('data-due="later"');
    expect(one(Date.parse("2027-01-01T10:00:00Z"))).toContain("Rok <b");
    expect(one(Date.parse("2027-01-01T10:00:00Z"))).toContain("31. siječnja 2027. u 23:59");
    expect(one(Date.parse("2027-01-31T10:00:00Z"))).toContain(t.workspace.dueSoon.split("{time}")[0]);
    expect(one(Date.parse("2027-02-01T10:00:00Z"))).toContain(t.workspace.duePassed.split("{time}")[0]);
  });

  it("measures the deadline against now", () => {
    expect(dueState(DUE, Date.parse(DUE) - 25 * 3600_000)).toBe("later");
    expect(dueState(DUE, Date.parse(DUE) - 3600_000)).toBe("soon");
    expect(dueState(DUE, Date.parse(DUE))).toBe("passed");
    expect(dueState("nije datum", 0)).toBeNull();
  });
});