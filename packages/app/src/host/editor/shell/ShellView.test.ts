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
  // ED-MENTOR-POGLED (Daniel 18. 12.): no switch to a separate teacher page; the mentor's view is the top bar's
  // "Mentor" on the same page (WorkspaceTopBar.mentor.dom.test).
  it("has no switch to a separate teacher page", () => {
    expect(html).not.toContain("Kako vidi nastavnik");
    expect(html).not.toContain("Pogled nastavnika");
    expect(html).not.toMatch(/<a[^>]*href=/);
    expect(html).toContain('data-shell-mode="write"');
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
