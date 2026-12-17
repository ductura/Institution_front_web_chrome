import { createElement, useContext } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { TopBarEndSlot, TopBarSlot, TopBarToolsSlot } from "../../../../../../src/components/editor/WorkspaceTopBar.tsx";
import { ShellView, type ShellViewProps } from "./ShellView";

/** What the top bar does with the shell: the view switch, then Povijest and Prečaci; the end slot stays empty. */
const Bar = () => createElement("header", null, useContext(TopBarSlot), useContext(TopBarToolsSlot), useContext(TopBarEndSlot));
const draw = (props: ShellViewProps = {}) => renderToStaticMarkup(createElement(ShellView, props, createElement(Bar)));

// Server rendering runs no effects: the first draw is the default view.
const html = draw();

describe("ShellView (first draw)", () => {
  it("shows the teacher's view as unavailable, with the reason, while it has no route", () => {
    expect(html).toMatch(/<button[^>]*aria-label="Kako vidi nastavnik"[^>]*disabled[^>]*>|<button[^>]*disabled[^>]*aria-label="Kako vidi nastavnik"/);
    expect(html).toContain("Pogled nastavnika još nije spojen na poslužitelj ustanove.");
  });
  // "Samo naslovi" is the ≡ in the rail's head (LeftPanel.dom.test) and the widths are chosen in "Prilagodi panel"
  // (prilagodi-panel.spec); the shell only draws their effect.
  it("draws the outline view off, without its banner", () => {
    expect(html).not.toContain("Prikaz samo naslova. Pisanje je isključeno");
  });
  // WEB-CSP-INLINE-STIL: the widths are no longer a <style> in the markup (the page policy refuses it); the shell
  // adopts shellCss(view) as a stylesheet on mount (adopted-style.test), and shell-model.test checks the rules.
  it("draws no <style> element and no style attribute, which the page policy (style-src 'self') refuses", () => {
    expect(html).not.toMatch(/<style/);
    expect(html).not.toMatch(/\sstyle=/);
    expect(html).not.toContain(">Uska<");
  });
  it("offers the teacher's view when it has a route", () => {
    const live = draw({ teacherHref: "/x" });
    expect(live).not.toContain("Pogled nastavnika još nije spojen");
    expect(live).toMatch(/<a[^>]*href="\/x"[^>]*>/);
  });
  it("has the prototype's Povijest and Prečaci buttons in the bar (nf2.js header()), before the sheet colour", () => {
    // ED-DIZ (gornja traka): icon buttons whose name is still the word, the only text inside the button.
    expect(html).toMatch(/<button[^>]*title="Povijest i usporedba"[^>]*><svg[^>]*aria-hidden="true"[\s\S]*?<\/svg><span[^>]*>Povijest<\/span><\/button>/);
    expect(html).toMatch(/<button[^>]*title="Prečaci \(Ctrl\+\/\)"[^>]*><svg[^>]*aria-hidden="true"[\s\S]*?<\/svg><span[^>]*>Prečaci<\/span><\/button>/);
    expect(html.indexOf(">Povijest<")).toBeLessThan(html.indexOf(">Prečaci<"));
  });
  it("has no layout menu of its own: its entries are in Prikaz, Umetni and the rail (toolbar2.js 124)", () => {
    expect(html).not.toContain("data-shell-layout");
    expect(html).not.toContain("Raspored");
  });
  it("does not offer document commands before Start or around a submitted snapshot", () => {
    const inactive = draw({ editable: false, historyAvailable: false });
    expect(inactive).not.toContain('title="Povijest i usporedba"');
    expect(inactive).not.toContain('title="Prečaci (Ctrl+/)"');
  });
});
