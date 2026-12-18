// @vitest-environment jsdom
// ED-PROTO-JEDNAKO (L-panel): layout c (chapter cards, the phone default) keeps the rail head: search, ≡ and ⧉.
// EDF-1: the chapter's actions ("…") are reachable in layout c too, as the list's sheet button is gone.
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { editorPanelLayoutsHr as t } from "@/lib/i18n/messages.hr";

import { createEditorExtensionsV2 } from "@/editor";

const local = vi.hoisted(() => ({ editor: null as unknown, target: undefined as { min: number | null; max: number | null } | undefined }));
vi.mock("../LocalDocument", () => ({ useLocalEditor: () => local.editor, useLocalEditorIfAny: () => local.editor }));
vi.mock("../../../../packages/app/src/host/editor/chapter-length/use-chapter-targets", () => ({ useChapterTargets: () => ({ get: () => local.target }) }));
import { onChapterMenuRequest } from "../../../../packages/app/src/host/editor/left/chapter-menu-event";
import { barPercent, insertChapter, LeftPanel, SheetChapterAction } from "./LeftPanel";
import { assistHr } from "../../../../packages/app/src/host/editor/assist/messages.hr";
import { leftHr } from "../../../../packages/app/src/host/editor/left/messages.hr";
import { layoutPrefsHr } from "./messages.hr";
import { requestRevealSection } from "./reveal-section";
import { dialogOffered, offerDialog, requestDialog } from "../commands/dialog-request";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  (local.editor as Editor | null)?.destroy();
  local.editor = null;
  local.target = undefined;
});

it.each(["a", "c"] as const)("layout %s draws the rail tools, ≡ and the contents copy", (layout) => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={() => undefined}
    sections={{ railTools: () => <div data-rail-tools=""><input aria-label="Ogledna pretraga" /></div> }} />));
  // STUD-2: layout a keeps the search behind the subhead's search icon, which opens it and puts the cursor in it; c keeps it open.
  if (layout === "a") {
    expect(host.querySelector('input[aria-label="Ogledna pretraga"]')).toBeNull();
    const toggle = host.querySelector<HTMLButtonElement>(`button[aria-label="${assistHr.jump.searchLabel}"]`)!;
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    act(() => toggle.click());
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(host.querySelector('input[aria-label="Ogledna pretraga"]'));
  }
  expect(host.querySelector('input[aria-label="Ogledna pretraga"]')).not.toBeNull();
  expect(host.querySelector(`button[aria-label="${t.outlineOnly}"]`)).not.toBeNull();
  expect([...host.querySelectorAll("button")].some((b) => b.textContent?.includes(t.copyToc) || b.getAttribute("aria-label") === t.copyToc
    || b.title === t.copyToc)).toBe(true);
});

// ED-CIJELI: the row's progress bar fills against the goal when there is one, else against the longest chapter.
it("barPercent follows the goal, falls back to the longest chapter and stays within 0 to 100", () => {
  expect(barPercent(400, { min: 800, max: null }, 1000)).toBe(50);
  expect(barPercent(300, undefined, 600)).toBe(50);
  expect(barPercent(0, undefined, 0)).toBe(0);
  expect(barPercent(5000, { min: 800, max: null }, 1000)).toBeLessThanOrEqual(100);
});

it("names the row parts and the same-as-desktop choice in the prototype's words", () => {
  expect(layoutPrefsHr.same).toBe("Isti raspored");
  expect(layoutPrefsHr.rowParts.bar).toBe("Traka napretka");
  expect(layoutPrefsHr.barTitle(120, 800)).toBe("120 od 800 riječi");
});

const twoChapters = () => {
  let n = 0;
  // Ids so the chapter goals (keyed by heading id) can reach the rows.
  const heading = (level: number, text: string) => ({ type: "heading", attrs: { level, nodeId: `00000000-0000-4000-8000-00000000000${++n}` }, content: [{ type: "text", text }] });
  local.editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), content: { type: "doc", content: [
    heading(2, "Prvo ogledno poglavlje"), { type: "paragraph", content: [{ type: "text", text: "Dvije riječi." }] }, heading(2, "Drugo ogledno poglavlje"),
  ] } });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  return host;
};

it("offers the chapter dialog only while the sheet accepts changes, even with no outline mounted", () => {
  const host = twoChapters();
  const editor = local.editor as Editor;
  act(() => root!.render(<SheetChapterAction />));
  expect(dialogOffered("chapter")).toBe(true);
  expect(host.querySelector("[data-chapter-tail] button")?.textContent).toBe(leftHr.addChapter.title);
  act(() => editor.setEditable(false));
  expect(host.querySelector("[data-chapter-tail]")).toBeNull();
  expect(dialogOffered("chapter")).toBe(false);
  expect(requestDialog("chapter")).toBe(false);
});

it("adds a chapter before the chosen heading, keeping old IDs and minting IDs for both new blocks", () => {
  twoChapters();
  const editor = local.editor as Editor;
  const second = editor.state.doc.child(2).attrs.nodeId as string;
  expect(insertChapter(editor, "  ", 2, second)).toBe(false);
  expect(insertChapter(editor, "Novo", 2, "gone")).toBe(false);
  expect(insertChapter(editor, "  Novo  ", 2, second)).toBe(true);
  const { doc, selection } = editor.state;
  expect(doc.child(2).textContent).toBe("Novo");
  expect(doc.child(2).attrs.level).toBe(2);
  expect(doc.child(3).type.name).toBe("paragraph");
  expect(selection.$from.parent).toBe(doc.child(3));
  expect(doc.child(4).attrs.nodeId).toBe(second);
  const ids = [doc.child(2).attrs.nodeId, doc.child(3).attrs.nodeId, second];
  expect(ids.every((id) => typeof id === "string" && id.length > 0)).toBe(true);
  expect(new Set(ids).size).toBe(3);
  expect(insertChapter(editor, "Podnaslov", 3, "end")).toBe(true);
  expect(editor.state.doc.child(5).attrs.level).toBe(3);
  editor.setEditable(false);
  expect(insertChapter(editor, "Još", 2, "end")).toBe(false);
});

// ED-CIJELI §2.1 (layout B, prototype `.rbdet`): the chapter's details stand once, in a row under the chapter's own row.
it("layout b: the chapter's details are one row right under the active chapter's row", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="b" settings={null} onJump={() => undefined} sections={{ chapter: <p>Ogledne pojedinosti</p> }} />));
  const details = host.querySelectorAll("li[data-row-details]");
  expect(details).toHaveLength(1);
  expect(details[0]!.textContent).toBe("Ogledne pojedinosti");
  expect(details[0]!.previousElementSibling?.tagName).toBe("LI");
  expect(details[0]!.previousElementSibling?.hasAttribute("data-row-details")).toBe(false);
  expect([...host.querySelectorAll("p")].filter((p) => p.textContent === "Ogledne pojedinosti")).toHaveLength(1);
});

// STUD-2: the faculty card shows only with a title (the institution, the course, a link to the works); a chapter row ends in a
// percent chip only against a goal (never "0%"); the head reads "Sadržaj rada".
it("draws the faculty card only when it has a title, and a percent chip only on chapters with a goal", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined} />));
  expect(host.querySelector("[data-rail-faculty]")).toBeNull();
  expect(host.querySelector(".outline__head > h2")?.textContent).toBe("Sadržaj rada");
  expect(host.querySelectorAll("li .rchip")).toHaveLength(0);
  local.target = { min: 4, max: null };
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined}
    sections={{ faculty: { title: "Ogledni fakultet", program: "Kolegij A", href: "/aplikacija/student/moji-radovi" } }} />));
  // "Dvije riječi." is half of the 4-word goal; the empty second chapter shows no "0%".
  expect([...host.querySelectorAll("li .rchip")].map((chip) => chip.textContent)).toEqual(["50%"]);
  const card = host.querySelector<HTMLAnchorElement>("a[data-rail-faculty]")!;
  expect(card.getAttribute("href")).toBe("/aplikacija/student/moji-radovi");
  expect(card.title).toBe(leftHr.faculty("Ogledni fakultet"));
  expect(card.textContent).toContain("Kolegij A, moji radovi");
  expect(card.querySelector("b")?.textContent).toBe("Ogledni fakultet");
  expect(card.querySelector("small")?.textContent).toBe("Kolegij A");
  expect(card.querySelector("[data-rail-switch]")).not.toBeNull();
  // The faculty alone on the first line (no dot); the second "<kind>, <course>", or whichever of the two is known.
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined}
    sections={{ faculty: { title: "Ogledni fakultet", kind: "Esej", program: "Kolegij A" } }} />));
  expect(host.querySelector("[data-rail-faculty] b")?.textContent).toBe("Ogledni fakultet");
  expect(host.querySelector("[data-rail-faculty] small")?.textContent).toBe("Esej, Kolegij A");
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined} sections={{ faculty: { title: "Ogledni fakultet", kind: "Esej" } }} />));
  expect(host.querySelector("[data-rail-faculty] small")?.textContent).toBe("Esej");
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined} sections={{ faculty: { title: "  " } }} />));
  expect(host.querySelector("[data-rail-faculty]")).toBeNull();
});

// STUD-2 (package): the subchapters start folded and no row carries a caret; the chapter's row opens them, and only then
// does "▾" stand there to fold them again.
it("layout a: subchapters start folded, open from the chapter's row and fold back with the caret", () => {
  const heading = (level: number, text: string, n: number) => ({ type: "heading", attrs: { level, nodeId: `00000000-0000-4000-8000-00000000001${n}` }, content: [{ type: "text", text }] });
  local.editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), content: { type: "doc", content: [
    heading(2, "Ogledno poglavlje", 1), { type: "paragraph", content: [{ type: "text", text: "Tekst." }] },
    heading(3, "Ogledno potpoglavlje", 2), { type: "paragraph", content: [{ type: "text", text: "Tekst." }] },
  ] } });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined} />));
  const titles = () => [...host.querySelectorAll("li.outline__item .rt")].map((title) => title.textContent);
  const chapter = () => host.querySelector<HTMLButtonElement>("li.l2 > .outline__link")!;
  expect(titles()).toEqual(["Ogledno poglavlje"]);
  expect(host.querySelectorAll("li .car")).toHaveLength(0);
  expect(chapter().getAttribute("aria-expanded")).toBe("false");
  act(() => chapter().click());
  expect(titles()).toEqual(["Ogledno poglavlje", "Ogledno potpoglavlje"]);
  expect(chapter().getAttribute("aria-expanded")).toBe("true");
  const caret = host.querySelector<HTMLButtonElement>("li.l2 > button.car")!;
  expect(caret.textContent).toBe("▾");
  act(() => caret.click());
  expect(titles()).toEqual(["Ogledno poglavlje"]);
  expect(host.querySelectorAll("li .car")).toHaveLength(0);
});

// STUD-2 (package `.leftRows` first row, `.preferences` (?)): "Pronađi alat" asks for the palette, the (?) for the shortcut list.
it("layout a: \"Pronađi alat\" asks for the palette and the (?) for the shortcut list", () => {
  const host = twoChapters();
  const asked: string[] = [];
  const listen = (event: Event) => { asked.push((event as CustomEvent<string>).detail); event.preventDefault(); };
  document.addEventListener("ductura:editor-dialog", listen);
  // Without a host for the dialogs (a read-only view) the two buttons are not drawn.
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined} />));
  expect(host.querySelector('[data-rail-row="find"], [data-rail-help]')).toBeNull();
  const withdraw = [offerDialog("palette"), offerDialog("shortcuts")];
  try {
    act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined} sections={{}} />));
    const find = host.querySelector<HTMLButtonElement>('[data-rail-sections] > button[data-rail-row="find"]')!;
    expect(find.textContent).toBe(`${leftHr.tools.find}${leftHr.tools.findKeys}`);
    expect(host.querySelector("[data-rail-sections]")!.firstElementChild).toBe(find);
    act(() => find.click());
    act(() => host.querySelector<HTMLButtonElement>(`[data-rail-variant] button[aria-label="${leftHr.tools.shortcuts}"]`)!.click());
    expect(asked).toEqual(["palette", "shortcuts"]);
  } finally {
    withdraw.forEach((take) => act(() => take()));
    document.removeEventListener("ductura:editor-dialog", listen);
  }
  expect(host.querySelector('[data-rail-row="find"], [data-rail-help]')).toBeNull();
});

// STUD-2 (package `.leftRows`, `.preferences`): in layout a "Što sada" and the thesis are rows under the chapters, and the way of
// listing with its settings closes the column after the foot, outside what scrolls.
it("layout a: \"Što sada\" and the thesis are rows under the chapters, and \"Prikaz\" comes after the foot", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="a" settings={<button type="button" role="menuitem">Prilagodi panel</button>} onJump={() => undefined}
    sections={{ top: <p data-next-step="">Ogledni korak</p>, thesis: <div data-rail-thesis="">Ogledna teza</div>, footer: <button data-rail-foot="" /> }} />));
  const rows = host.querySelector("[data-rail-sections]")!;
  const next = rows.querySelector<HTMLDetailsElement>('details[data-rail-section="next"]')!;
  expect(next.querySelector("summary")?.textContent).toBe(leftHr.requirements.card);
  expect(next.querySelector("[data-next-step]")).not.toBeNull();
  expect(rows.querySelector("[data-rail-row=\"thesis\"] [data-rail-thesis]")).not.toBeNull();
  expect(host.querySelector("nav [data-rail-thesis]")).toBeNull();
  const variant = host.querySelector("[data-rail-variant]")!;
  expect(variant.closest("[data-rail-scroll]")).toBeNull();
  expect(variant.previousElementSibling?.hasAttribute("data-rail-foot")).toBe(true);
  expect(variant.textContent).toContain("Prilagodi panel");
  // STUD-2 (package `.preferences`): one row "Prikaz" opens the way of listing and the settings; Escape closes it.
  const view = variant.querySelector<HTMLDetailsElement>("details[data-rail-view]")!;
  expect(view.querySelector("summary")?.textContent).toBe(leftHr.tools.view);
  const menu = view.querySelector("[data-rail-view-menu]")!;
  expect(menu.textContent).toContain("Prilagodi panel");
  // ED-PRIKAZ: the sample's menu actions: the way of listing is a radio item with a check mark on the current one.
  expect(menu.getAttribute("role")).toBe("menu");
  const ways = [...menu.querySelectorAll<HTMLElement>("[role=\"menuitemradio\"]")];
  expect(ways.map((way) => way.getAttribute("aria-checked"))).toEqual(["true", "false", "false"]);
  expect(ways[0]!.querySelector("svg")).not.toBeNull();
  expect(ways[1]!.querySelector("svg")).toBeNull();
  view.open = true;
  act(() => { view.querySelector("button")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(view.open).toBe(false);
  expect(document.activeElement).toBe(view.querySelector("summary"));
});

// ED-CIJELI §2.1 (layout C, prototype `.rcm` and `.rbar` in `.rcc`): a card says its words against the goal and draws a bar.
it("layout c: a chapter card has its words line and a decorative bar", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="c" settings={null} onJump={() => undefined} />));
  const card = [...host.querySelectorAll<HTMLButtonElement>("button[data-chapter]")].find((b) => b.textContent?.includes("Prvo ogledno poglavlje"))!;
  expect(card.querySelector("small")?.textContent).toMatch(/riječi/u);
  const bar = card.querySelector("[data-row-bar]");
  expect(bar?.getAttribute("aria-hidden")).toBe("true");
  expect(bar?.hasAttribute("role")).toBe(false);
});

it("layout c: the open chapter and each subchapter have their \"…\", which opens the chapter's actions beside it", () => {
  const heading = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
  local.editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), content: { type: "doc", content: [
    heading(2, "Ogledno poglavlje"), heading(3, "Ogledno potpoglavlje"),
  ] } });
  const anchors: (HTMLElement | null)[] = [];
  const stop = onChapterMenuRequest((anchor) => anchors.push(anchor));
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<LeftPanel layout="c" settings={null} onJump={() => undefined} />));
  const card = [...host.querySelectorAll<HTMLButtonElement>("button[data-chapter]")].find((b) => b.textContent?.includes("Ogledno poglavlje"));
  act(() => card!.click());
  const more = (title: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${t.chapterActions(title)}"]`);
  expect(more("Ogledno poglavlje")).not.toBeNull();
  expect(more("Ogledno potpoglavlje")).not.toBeNull();
  act(() => more("Ogledno potpoglavlje")!.click());
  expect(anchors).toEqual([more("Ogledno potpoglavlje")]);
  stop();
});

// ED-CIJELI (prototype rail.js `titleRow`, `.rtitle`): the work's name stands over the chapters when the text has no level 1 heading.
it("layout b draws the work's name over the chapters when the text has no level 1 heading, and none without a name", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="b" settings={null} onJump={() => undefined} sections={{ workTitle: "Ogledni naslov rada" }} />));
  const title = host.querySelector("button.outline__title");
  expect(title?.textContent).toBe("Ogledni naslov rada");
  expect(title!.compareDocumentPosition(host.querySelector("ol.outline")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  act(() => root!.render(<LeftPanel layout="b" settings={null} onJump={() => undefined} sections={{ workTitle: "  " }} />));
  expect(host.querySelector("button.outline__title")).toBeNull();
});

// STUD-2 (package): layout a has no line with the work's name; "Sadržaj rada" itself leads to the start and names it.
it("layout a: the head \"Sadržaj rada\" leads to the work's start instead of a line with the work's name", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined} sections={{ workTitle: "Ogledni naslov rada" }} />));
  expect(host.querySelector("button.outline__title")).toBeNull();
  const top = host.querySelector<HTMLButtonElement>(".outline__head > h2 > button.outline__top")!;
  expect(top.textContent).toBe("Sadržaj rada");
  // No level 1 heading in the text, so the work's name stands in for it.
  expect(top.title).toBe(leftHr.tools.toTop("Ogledni naslov rada"));
  expect(leftHr.tools.toTop("")).toBe("Na početak rada");
});

// STUD-2 (package "Literatura" row): drawn only when the text has a reference list, and it leads there.
it("layout a: the \"Literatura\" row shows only with a reference list and leads to it", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined} sections={{}} />));
  expect(host.querySelector('[data-rail-row="literature"]')).toBeNull();
  act(() => root!.unmount());
  const list = document.createElement("section");
  list.setAttribute("data-sheet-bibliography", "");
  const scrolled = vi.fn();
  list.scrollIntoView = scrolled;
  document.body.append(list);
  root = createRoot(host);
  const jumped = vi.fn();
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={jumped} sections={{}} />));
  const row = host.querySelector<HTMLButtonElement>('[data-rail-row="literature"]')!;
  expect(row.textContent).toBe(leftHr.tools.literature);
  act(() => row.click());
  expect(scrolled).toHaveBeenCalled();
  expect(jumped).toHaveBeenCalled();
});

// STUD-2 (package rows "Struktura rada", "Moje bilješke", "Povijest rada"): every part keeps its id and lands in one of the three.
it("layout a: the parts sit under the package's three rows, and a reveal opens the row too", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined}
    sections={{ top: <p data-next-step="">Ogledni korak</p>, thesis: <div data-rail-thesis="">Ogledna teza</div>, stash: <p>Ogledna ostava</p> }} />));
  const group = (id: string) => host.querySelector<HTMLDetailsElement>(`[data-rail-sections] > details[data-rail-group="${id}"]`);
  expect(group("structure")!.querySelector("summary")?.textContent).toBe(leftHr.groups.structure);
  expect(group("structure")!.querySelector('[data-rail-section="next"]')).not.toBeNull();
  expect(group("structure")!.querySelector("[data-rail-thesis]")).not.toBeNull();
  expect(group("notes")!.querySelector('[data-rail-section="stash"]')).not.toBeNull();
  expect(group("notes")!.open).toBe(false);
  act(() => { requestRevealSection("stash"); });
  expect(group("notes")!.open).toBe(true);
  expect(group("notes")!.querySelector<HTMLDetailsElement>('[data-rail-section="stash"]')!.open).toBe(true);
});

// A request to reveal a section (the source notebook asks for "stash") opens its Details in layouts a and c, selects its tab in b.
it.each(["a"] as const)("layout %s: a reveal request opens the stash section's Details", (layout) => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={() => undefined} sections={{ stash: <p>Ogledna ostava</p> }} />));
  const section = host.querySelector<HTMLDetailsElement>('details[data-rail-section="stash"]')!;
  expect(section.open).toBe(false);
  act(() => { requestRevealSection("stash"); });
  expect(section.open).toBe(true);
});

it.each(["a"] as const)("layout %s: a reveal request draws a section the person hid, and opens it", (layout) => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={() => undefined} parts={{ hideParts: ["stash"] }}
    sections={{ stash: <p>Ogledna ostava</p> }} />));
  expect(host.querySelector('details[data-rail-section="stash"]')).toBeNull();
  act(() => { requestRevealSection("stash"); });
  expect(host.querySelector<HTMLDetailsElement>('details[data-rail-section="stash"]')?.open).toBe(true);
});

// Layout c (prototype `railC`): the lower parts are rows; a reveal request opens that part as a page with "‹ Sva poglavlja".
it("layout c: a reveal request opens the stash as a page of its own and the back button returns to the chapters", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="c" settings={null} onJump={() => undefined} sections={{ stash: <p>Ogledna ostava</p> }} />));
  expect(host.querySelector("[data-rail-subpage]")).toBeNull();
  expect(host.querySelector('button[data-rail-section="stash"]')).not.toBeNull();
  act(() => { requestRevealSection("stash"); });
  const page = host.querySelector("[data-rail-subpage]")!;
  expect(page.textContent).toContain("Ogledna ostava");
  expect(page.querySelector("h2.rsub")?.textContent).toBe(t.leftSections.stash);
  act(() => { page.querySelector<HTMLButtonElement>("button.rback")!.click(); });
  expect(host.querySelector("[data-rail-subpage]")).toBeNull();
});

it("layout b: a reveal request for a hidden section adds its tab and selects it", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="b" settings={null} onJump={() => undefined} parts={{ hideParts: ["stash"] }}
    sections={{ stash: <p>Ogledna ostava</p> }} />));
  const stash = () => [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((tab) => tab.textContent === t.leftSections.stash);
  expect(stash()).toBeUndefined();
  act(() => { requestRevealSection("stash"); });
  expect(stash()?.getAttribute("aria-selected")).toBe("true");
});

it("layout b: a reveal request selects the stash tab again after the person went elsewhere", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="b" settings={null} onJump={() => undefined} sections={{ stash: <p>Ogledna ostava</p> }} />));
  const tabs = () => [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const stash = () => tabs().find((tab) => tab.textContent === t.leftSections.stash)!;
  expect(stash().getAttribute("aria-selected")).toBe("false");
  act(() => { requestRevealSection("stash"); });
  expect(stash().getAttribute("aria-selected")).toBe("true");
  act(() => tabs()[0]!.click());
  expect(stash().getAttribute("aria-selected")).toBe("false");
  act(() => { requestRevealSection("stash"); });
  expect(stash().getAttribute("aria-selected")).toBe("true");
});

// ED-PRIKAZ: choosing a way of listing in the "Prikaz" menu tells the choice and closes the menu.
it("the Prikaz menu: picking a way of listing reports it and closes the menu", () => {
  const host = twoChapters();
  const picked: string[] = [];
  act(() => root!.render(<LeftPanel layout="a" settings={<button type="button" role="menuitem">Prilagodi panel</button>} onJump={() => undefined}
    onLayout={(next) => picked.push(next)} />));
  const view = host.querySelector<HTMLDetailsElement>("details[data-rail-view]")!;
  view.open = true;
  const second = view.querySelectorAll<HTMLButtonElement>("[role=\"menuitemradio\"]")[1]!;
  act(() => second.click());
  expect(picked).toEqual(["b"]);
  expect(view.open).toBe(false);
});
