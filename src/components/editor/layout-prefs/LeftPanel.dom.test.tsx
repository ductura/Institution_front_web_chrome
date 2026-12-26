// @vitest-environment jsdom
// ED-PROTO-JEDNAKO (L-panel), ED-RASPORED: every layout keeps the rail head (search, ≡ and ⧉) and layout a's chapter rows.
// EDF-1: the chapter's actions ("…") are reachable in layout c too.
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

it.each(["a", "b", "c"] as const)("layout %s draws the rail tools, ≡ and the contents copy", (layout) => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={() => undefined}
    sections={{ railTools: () => <div data-rail-tools=""><input aria-label="Ogledna pretraga" /></div> }} />));
  // STUD-2, ED-RASPORED: every layout keeps the search behind the subhead's search icon, which opens it and puts the cursor in it.
  expect(host.querySelector('input[aria-label="Ogledna pretraga"]')).toBeNull();
  const toggle = host.querySelector<HTMLButtonElement>(`button[aria-label="${assistHr.jump.searchLabel}"]`)!;
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  act(() => toggle.click());
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  expect(document.activeElement).toBe(host.querySelector('input[aria-label="Ogledna pretraga"]'));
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

it.each(["a", "b", "c"] as const)("layout %s: student can reach every first-level chapter and nested heading", (layout) => {
  const host = twoChapters();
  const editor = local.editor as Editor;
  const heading = (level: number, title: string, n: number) => ({
    type: "heading", attrs: { level, nodeId: `00000000-0000-4000-8000-00000000001${n}` }, content: [{ type: "text", text: title }],
  });
  const chapters = [heading(1, "Uvod", 1), heading(2, "Cilj", 2), heading(1, "Metoda", 3)];
  editor.commands.setContent({ type: "doc", content: chapters });
  const close = vi.fn();
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={close} sections={{ workTitle: "Ogledni rad" }} />));
  const links = () => [...host.querySelectorAll<HTMLButtonElement>(".outline__link")];
  expect(links().map(link => link.querySelector(".rt")?.textContent)).toEqual(["Uvod", "Cilj", "Metoda"]);
  for (const index of chapters.keys()) {
    act(() => links()[index]!.click());
    expect(editor.state.selection.$from.parent.attrs.nodeId).toBe(editor.state.doc.child(index).attrs.nodeId);
  }
  expect(close).toHaveBeenCalledTimes(3);
  expect(host.querySelector(`button[aria-label="${t.chapterActions("Cilj")}"]`)).not.toBeNull();

  act(() => root!.render(null));
  editor.commands.setContent({ type: "doc", content: chapters.filter(h => h.attrs.level === 1) });
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={close} />));
  expect(links().map(link => link.querySelector(".rt")?.textContent)).toEqual(["Uvod", "Metoda"]);
  expect(host.querySelector("nav .rail-empty, [data-start-wizard]")).toBeNull();
  expect(host.querySelector(".outline__add")).not.toBeNull();
});

it("offers the chapter dialog only while the sheet accepts changes, even with no outline mounted", () => {
  const host = twoChapters();
  const editor = local.editor as Editor;
  act(() => root!.render(<SheetChapterAction />));
  expect(dialogOffered("chapter")).toBe(true);
  expect(host.querySelector("[data-chapter-tail] button")?.textContent).toBe(leftHr.addChapter.title);
  act(() => editor.setEditable(false));
  expect(host.querySelector("[data-chapter-tail] button")).toBeNull();
  expect(host.querySelector("[data-chapter-tail]")?.textContent).toBe("Kraj rada");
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

// ED-RASPORED (layout b, sample `.filters`): under the chapters stand the three groups as tabs on one line; the chapter's
// sheet stands once, in the chosen "Struktura" tab, and the chapter list is the same as layout a's.
it("layout b: the groups are tabs under the chapter list, and the chapter's sheet stands once under Struktura", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="b" settings={null} onJump={() => undefined}
    sections={{ chapter: <p>Ogledne pojedinosti</p>, stash: <p>Ogledna ostava</p> }} />));
  const tabs = [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  expect(tabs.map((tab) => tab.textContent)).toEqual([leftHr.groupTabs.structure, leftHr.groupTabs.notes]);
  expect(tabs[0]!.getAttribute("aria-selected")).toBe("true");
  const sheet = host.querySelectorAll('details[data-rail-section="chapter"]');
  expect(sheet).toHaveLength(1);
  expect(sheet[0]!.textContent).toContain("Ogledne pojedinosti");
  expect(host.querySelector("ol.outline")!.compareDocumentPosition(host.querySelector('[role="tablist"]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(host.querySelector("li[data-row-details]")).toBeNull();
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
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined}
    sections={{ faculty: { title: "Ogledni fakultet", program: "Kolegij A", href: "/aplikacija/nastavnik/moji-kolegiji", destination: "courses" } }} />));
  const courses = host.querySelector<HTMLAnchorElement>("a[data-rail-faculty]")!;
  expect(courses.getAttribute("href")).toBe("/aplikacija/nastavnik/moji-kolegiji");
  expect(courses.title).toBe("Ogledni fakultet, moji kolegiji");
  expect(courses.textContent).toContain("Kolegij A, moji kolegiji");
  expect(courses.textContent).not.toContain("moji radovi");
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

// ED-LIJEVO-ZAGLAVLJE (sample `.institution`): with `works` the card is a button that opens that dialog; it closes again.
it("opens the works dialog from the faculty card when the host gives one", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined}
    sections={{ faculty: { title: "Ogledni fakultet", program: "Kolegij A", href: "/aplikacija/student/moji-radovi",
      works: (close) => <div role="dialog" aria-label="Moji radovi"><button type="button" onClick={close}>Zatvori</button></div> } }} />));
  expect(host.querySelector("a[data-rail-faculty]")).toBeNull();
  const card = host.querySelector<HTMLButtonElement>("button[data-rail-faculty]")!;
  expect(card.getAttribute("aria-haspopup")).toBe("dialog");
  expect(card.title).toBe(leftHr.faculty("Ogledni fakultet"));
  expect(card.querySelector("b")?.textContent).toBe("Ogledni fakultet");
  expect(document.querySelector('[role="dialog"][aria-label="Moji radovi"]')).toBeNull();
  act(() => card.click());
  const dialog = document.querySelector<HTMLElement>('[role="dialog"][aria-label="Moji radovi"]')!;
  expect(dialog).not.toBeNull();
  act(() => dialog.querySelector("button")!.click());
  expect(document.querySelector('[role="dialog"][aria-label="Moji radovi"]')).toBeNull();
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

// ED-POB-69: the rail's "Prikaz" leads to the one window of view modes, once the toolbar that draws it is on the page.
it("\"Prikaz\" opens \"Prikaz i čitanje\" itself while that window can open", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined} />));
  expect(host.querySelector("[data-rail-view-menu]")).not.toBeNull();
  const asked = vi.fn((event: Event) => event.preventDefault());
  document.addEventListener("ductura:editor-dialog", asked);
  let withdraw = () => {};
  act(() => { withdraw = offerDialog("reading"); });
  // The window holds all of it, so no menu stands beside it.
  expect(host.querySelector("[data-rail-view-menu]")).toBeNull();
  const entry = host.querySelector<HTMLElement>("details[data-rail-view] > summary")!;
  expect(entry.getAttribute("aria-haspopup")).toBe("dialog");
  act(() => entry.click());
  expect(host.querySelector<HTMLDetailsElement>("details[data-rail-view]")!.open).toBe(false);
  expect((asked.mock.calls[0]![0] as CustomEvent).detail).toBe("reading");
  document.removeEventListener("ductura:editor-dialog", asked);
  act(() => withdraw());
});

// ED-RASPORED: layouts b and c draw the same chapter rows as layout a (the sample's `.chapter`), each with its progress bar.
it.each(["b", "c"] as const)("layout %s draws layout a's chapter rows, each chapter with its progress bar", (layout) => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined} />));
  const rowsOfA = [...host.querySelectorAll("ol.outline > li")].map((li) => li.outerHTML);
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={() => undefined} />));
  expect([...host.querySelectorAll("ol.outline > li")].map((li) => li.outerHTML)).toEqual(rowsOfA);
  const row = [...host.querySelectorAll("ol.outline > li")].find((li) => li.textContent?.includes("Prvo ogledno poglavlje"))!;
  expect(row.querySelector('[data-row-bar][role="progressbar"]')).not.toBeNull();
  expect(host.querySelector("button[data-chapter]")).toBeNull();
});

it("layout c: the chapter and each subchapter row have their \"…\", which opens the chapter's actions beside it", () => {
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
  const row = [...host.querySelectorAll<HTMLButtonElement>("ol.outline button.ram")].find((b) => b.textContent?.includes("Ogledno poglavlje"));
  act(() => row!.click());
  const more = (title: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${t.chapterActions(title)}"]`);
  expect(more("Ogledno poglavlje")).not.toBeNull();
  expect(more("Ogledno potpoglavlje")).not.toBeNull();
  act(() => more("Ogledno potpoglavlje")!.click());
  expect(anchors).toEqual([more("Ogledno potpoglavlje")]);
  stop();
});

it.each(["a", "b", "c"] as const)("layout %s: chapter actions find a mounted open chapter section", (layout) => {
  const host = twoChapters();
  const anchors: (HTMLElement | null)[] = [];
  const stop = onChapterMenuRequest((anchor) => anchors.push(anchor));
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={() => undefined}
    sections={{ chapter: <p>Ogledne radnje poglavlja</p>, stash: <p>Ogledna ostava</p> }} />));
  if (layout === "b") {
    const notes = [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((tab) => tab.textContent === leftHr.groupTabs.notes)!;
    act(() => notes.click());
  }
  const action = host.querySelector<HTMLButtonElement>(`button[aria-label="${t.chapterActions("Drugo ogledno poglavlje")}"]`)!;
  act(() => action.click());
  const section = host.querySelector<HTMLDetailsElement>('details[data-rail-section="chapter"]')!;
  expect(section.open).toBe(true);
  if (layout === "c") {
    expect(host.querySelector('[data-rail-subpage="structure"]')).not.toBeNull();
    expect(anchors).toEqual([section.querySelector("summary")]);
  } else {
    expect(anchors).toEqual([action]);
  }
  expect(anchors[0]?.isConnected).toBe(true);
  stop();
});

// STUD-2 (package): no layout has a line with the work's name; "Sadržaj rada" itself leads to the start and names it.
it.each(["a", "b", "c"] as const)("layout %s: the head \"Sadržaj rada\" leads to the work's start instead of a line with the work's name", (layout) => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={() => undefined} sections={{ workTitle: "Ogledni naslov rada" }} />));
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

it.each(["a", "b", "c"] as const)("layout %s keeps a Literatura chapter and a distinct link to the generated sources", (layout) => {
  const host = twoChapters();
  const editor = local.editor as Editor;
  expect(insertChapter(editor, "Literatura", 2, "end")).toBe(true);
  const list = document.createElement("section");
  list.setAttribute("data-sheet-bibliography", "");
  list.scrollIntoView = vi.fn();
  document.body.append(list);
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={() => undefined} sections={{}} />));
  expect(host.querySelectorAll(".outline__link")).toHaveLength(3);
  expect(host.querySelector(".outline")?.textContent).toContain("Literatura");
  const row = host.querySelector<HTMLButtonElement>('[data-rail-row="literature"]')!;
  expect(row.textContent).toBe("Popis izvora");
  act(() => row.click());
  expect(list.scrollIntoView).toHaveBeenCalledOnce();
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

// ED-RASPORED (layout c, sample `.leftRows` and `.subhead`): the three groups are rows under the chapters; a reveal request opens
// the stash's group as a page of its own, with a row back to "Sadržaj rada", and opens the stash in it.
it("layout c: a reveal request opens the notes group as a page with the stash open, and the back row returns to the chapters", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="c" settings={null} onJump={() => undefined} sections={{ stash: <p>Ogledna ostava</p> }} />));
  expect(host.querySelector("[data-rail-subpage]")).toBeNull();
  expect([...host.querySelectorAll("button[data-rail-open]")].map((b) => b.getAttribute("data-rail-open"))).toEqual(["structure", "notes"]);
  act(() => { requestRevealSection("stash"); });
  const page = host.querySelector("[data-rail-subpage]")!;
  expect(page.getAttribute("data-rail-subpage")).toBe("notes");
  expect(page.querySelector("h2[data-rail-subhead]")?.textContent).toBe(leftHr.groups.notes);
  expect(page.querySelector("button[data-rail-back]")?.textContent).toBe(leftHr.tools.back);
  expect(page.querySelector<HTMLDetailsElement>('details[data-rail-section="stash"]')?.open).toBe(true);
  expect(host.querySelector("ol.outline")).toBeNull();
  act(() => { page.querySelector<HTMLButtonElement>("button[data-rail-back]")!.click(); });
  expect(host.querySelector("[data-rail-subpage]")).toBeNull();
  expect(host.querySelector("ol.outline")).not.toBeNull();
  act(() => { host.querySelector<HTMLButtonElement>('button[data-rail-open="structure"]')!.click(); });
  expect(host.querySelector("[data-rail-subpage]")?.getAttribute("data-rail-subpage")).toBe("structure");
});

it("layout b: a reveal request for a hidden section adds its group's tab and selects it", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="b" settings={null} onJump={() => undefined} parts={{ hideParts: ["stash", "thread"] }}
    sections={{ stash: <p>Ogledna ostava</p> }} />));
  const notes =() => [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((tab) => tab.textContent === leftHr.groupTabs.notes);
  expect(notes()).toBeUndefined();
  act(() => { requestRevealSection("stash"); });
  expect(notes()?.getAttribute("aria-selected")).toBe("true");
  expect(host.querySelector<HTMLDetailsElement>('details[data-rail-section="stash"]')?.open).toBe(true);
});

it("layout b: a reveal request selects the notes tab again after the person went elsewhere", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="b" settings={null} onJump={() => undefined} sections={{ stash: <p>Ogledna ostava</p> }} />));
  const tabs = () => [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const stash = () => tabs().find((tab) => tab.textContent === leftHr.groupTabs.notes)!;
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

it("replaces the empty rail on live updates and closes the mobile panel before following the heading", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const closed = vi.fn();
  const jump = vi.fn();
  const draw = (id: string) => act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={closed}
    sections={{ reader: { jump, headings: id ? [{ id, title: "Uvod", number: "1", level: 2, pos: 0 }] : [] } }} />));
  draw("");
  expect(host.querySelector(".outline__link")).toBeNull();
  draw("first");
  draw("updated");
  const button = host.querySelector<HTMLButtonElement>(".outline__link")!;
  expect(button.textContent).toContain("Uvod");
  act(() => button.click());
  expect(closed).toHaveBeenCalledOnce();
  await new Promise(requestAnimationFrame);
  expect(jump).toHaveBeenCalledWith("updated");
  expect(host.querySelector("[role=progressbar]")).toBeNull();
  expect(host.querySelector(".outline__add")).toBeNull();
});

it("keeps all first-level reader chapters and jumps to each stable destination", async () => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  const jump = vi.fn();
  const headings = [
    { id: "uvod", level: 1, title: "Uvod", number: "1", pos: 0 },
    { id: "cilj", level: 2, title: "Cilj", number: "1.1", pos: 1 },
    { id: "metoda", level: 1, title: "Metoda", number: "2", pos: 2 },
  ] as const;
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined}
    sections={{ reader: { jump, headings: [...headings] } }} />));
  const links = Array.from(host.querySelectorAll<HTMLButtonElement>(".outline__link"));
  expect(links.map(link => link.querySelector(".rt")?.textContent)).toEqual(headings.map(h => h.title));
  for (const link of links) act(() => link.click());
  await new Promise(requestAnimationFrame);
  expect(jump.mock.calls.map(([id]) => id)).toEqual(headings.map(h => h.id));
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined}
    sections={{ reader: { jump, headings: headings.filter(h => h.level === 1) } }} />));
  expect(host.querySelectorAll(".outline__link")).toHaveLength(2);
  expect(host.querySelector("nav .rail-empty")).toBeNull();
});

// Panel uređivača: the writing help stands under the row of the chapter the cursor is in; its row folds it and opens it again.
it.each(["a", "b", "c"] as const)("layout %s: the chapter's help opens under its own row and folds with it", (layout) => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={() => undefined}
    sections={{ lead: <p data-lead="">Ogledni korak</p>, coach: (id) => <p data-coach={id}>Ogledna pomoć</p> }} />));
  expect(host.querySelector("[data-lead]")).not.toBeNull();
  const row = (name: string) => [...host.querySelectorAll<HTMLElement>("li.outline__item")].find((li) => li.textContent?.includes(name))!;
  const link = (name: string) => row(name).querySelector<HTMLButtonElement>(".outline__link")!;
  act(() => link("Drugo ogledno poglavlje").click());
  expect(host.querySelectorAll("[data-coach]")).toHaveLength(1);
  expect(row("Drugo ogledno poglavlje").querySelector("[data-coach]")).not.toBeNull();
  expect(link("Drugo ogledno poglavlje").getAttribute("aria-expanded")).toBe("true");
  act(() => link("Drugo ogledno poglavlje").click());
  expect(host.querySelector("[data-coach]")).toBeNull();
  expect(link("Drugo ogledno poglavlje").getAttribute("aria-expanded")).toBe("false");
  act(() => link("Drugo ogledno poglavlje").click());
  expect(host.querySelector("[data-coach]")).not.toBeNull();
});
