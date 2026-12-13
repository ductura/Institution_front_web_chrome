// @vitest-environment jsdom
// ED-PROTO-JEDNAKO (L-panel): layout c (chapter cards, the phone default) keeps the rail head: search, ≡ and ⧉.
// EDF-1: the chapter's actions ("…") are reachable in layout c too, as the list's sheet button is gone.
import { Editor } from "@tiptap/core";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";

import { editorPanelLayoutsHr as t } from "@/lib/i18n/messages.hr";

import { createEditorExtensionsV2 } from "@/editor";

const local = vi.hoisted(() => ({ editor: null as unknown }));
vi.mock("../LocalDocument", () => ({ useLocalEditor: () => local.editor }));
import { onChapterMenuRequest } from "../../../../packages/app/src/host/editor/left/chapter-menu-event";
import { barPercent, LeftPanel } from "./LeftPanel";
import { assistHr } from "../../../../packages/app/src/host/editor/assist/messages.hr";
import { leftHr } from "../../../../packages/app/src/host/editor/left/messages.hr";
import { layoutPrefsHr } from "./messages.hr";
import { requestRevealSection } from "./reveal-section";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  (local.editor as Editor | null)?.destroy();
  local.editor = null;
});

it.each(["a", "c"] as const)("layout %s draws the rail tools, ≡ and the contents copy", (layout) => {
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={() => undefined}
    sections={{ railTools: () => <div data-rail-tools=""><input aria-label="Izmišljena pretraga" /></div> }} />));
  // STUD-2: layout a keeps the search behind the subhead's search icon, which opens it and puts the cursor in it; c keeps it open.
  if (layout === "a") {
    expect(host.querySelector('input[aria-label="Izmišljena pretraga"]')).toBeNull();
    const toggle = host.querySelector<HTMLButtonElement>(`button[aria-label="${assistHr.jump.searchLabel}"]`)!;
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    act(() => toggle.click());
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement).toBe(host.querySelector('input[aria-label="Izmišljena pretraga"]'));
  }
  expect(host.querySelector('input[aria-label="Izmišljena pretraga"]')).not.toBeNull();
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
  const heading = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
  local.editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), content: { type: "doc", content: [
    heading(2, "Prvo izmišljeno poglavlje"), { type: "paragraph", content: [{ type: "text", text: "Dvije riječi." }] }, heading(2, "Drugo izmišljeno poglavlje"),
  ] } });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  return host;
};

// ED-CIJELI §2.1 (layout B, prototype `.rbdet`): the chapter's details stand once, in a row under the chapter's own row.
it("layout b: the chapter's details are one row right under the active chapter's row", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="b" settings={null} onJump={() => undefined} sections={{ chapter: <p>Izmišljene pojedinosti</p> }} />));
  const details = host.querySelectorAll("li[data-row-details]");
  expect(details).toHaveLength(1);
  expect(details[0]!.textContent).toBe("Izmišljene pojedinosti");
  expect(details[0]!.previousElementSibling?.tagName).toBe("LI");
  expect(details[0]!.previousElementSibling?.hasAttribute("data-row-details")).toBe(false);
  expect([...host.querySelectorAll("p")].filter((p) => p.textContent === "Izmišljene pojedinosti")).toHaveLength(1);
});

// STUD-2: the faculty card shows only with data; the rows end in a percent chip; the head reads "Sadržaj rada".
it("draws the faculty card only when it has data, and a percent chip on chapter rows", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined} />));
  expect(host.querySelector("[data-rail-faculty]")).toBeNull();
  expect(host.querySelector(".outline__head > h2")?.textContent).toBe("Sadržaj rada");
  expect(host.querySelectorAll("li .rchip")).toHaveLength(2);
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined}
    sections={{ faculty: { abbr: "FPZG", title: "FPZG Diplomski", program: "Ispitni program" } }} />));
  expect(host.querySelector("[data-rail-faculty] b")?.textContent).toBe("FPZG Diplomski");
  expect(host.querySelector("[data-rail-crest]")?.textContent).toBe("FPZG");
});

// STUD-2 (package `.leftRows`, `.preferences`): in layout a "Što sada" and the thesis are rows under the chapters, and the way of
// listing with its settings closes the column after the foot, outside what scrolls.
it("layout a: \"Što sada\" and the thesis are rows under the chapters, and \"Prikaz\" comes after the foot", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="a" settings={<button type="button">Prilagodi panel</button>} onJump={() => undefined}
    sections={{ top: <p data-next-step="">Izmišljeni korak</p>, thesis: <div data-rail-thesis="">Izmišljena teza</div>, footer: <button data-rail-foot="" /> }} />));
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
});

// ED-CIJELI §2.1 (layout C, prototype `.rcm` and `.rbar` in `.rcc`): a card says its words against the goal and draws a bar.
it("layout c: a chapter card has its words line and a decorative bar", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="c" settings={null} onJump={() => undefined} />));
  const card = [...host.querySelectorAll<HTMLButtonElement>("button[data-chapter]")].find((b) => b.textContent?.includes("Prvo izmišljeno poglavlje"))!;
  expect(card.querySelector("small")?.textContent).toMatch(/riječi/u);
  const bar = card.querySelector("[data-row-bar]");
  expect(bar?.getAttribute("aria-hidden")).toBe("true");
  expect(bar?.hasAttribute("role")).toBe(false);
});

it("layout c: the open chapter and each subchapter have their \"…\", which opens the chapter's actions beside it", () => {
  const heading = (level: number, text: string) => ({ type: "heading", attrs: { level }, content: [{ type: "text", text }] });
  local.editor = new Editor({ element: document.createElement("div"), extensions: createEditorExtensionsV2(), content: { type: "doc", content: [
    heading(2, "Izmišljeno poglavlje"), heading(3, "Izmišljeno potpoglavlje"),
  ] } });
  const anchors: (HTMLElement | null)[] = [];
  const stop = onChapterMenuRequest((anchor) => anchors.push(anchor));
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root!.render(<LeftPanel layout="c" settings={null} onJump={() => undefined} />));
  const card = [...host.querySelectorAll<HTMLButtonElement>("button[data-chapter]")].find((b) => b.textContent?.includes("Izmišljeno poglavlje"));
  act(() => card!.click());
  const more = (title: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${t.chapterActions(title)}"]`);
  expect(more("Izmišljeno poglavlje")).not.toBeNull();
  expect(more("Izmišljeno potpoglavlje")).not.toBeNull();
  act(() => more("Izmišljeno potpoglavlje")!.click());
  expect(anchors).toEqual([more("Izmišljeno potpoglavlje")]);
  stop();
});

// ED-CIJELI (prototype rail.js `titleRow`, `.rtitle`): the work's name stands over the chapters when the text has no level 1 heading.
it("draws the work's name over the chapters when the text has no level 1 heading, and none without a name", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined} sections={{ workTitle: "Izmišljeni naslov rada" }} />));
  const title = host.querySelector("button.outline__title");
  expect(title?.textContent).toBe("Izmišljeni naslov rada");
  expect(title!.compareDocumentPosition(host.querySelector("ol.outline")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  act(() => root!.render(<LeftPanel layout="a" settings={null} onJump={() => undefined} sections={{ workTitle: "  " }} />));
  expect(host.querySelector("button.outline__title")).toBeNull();
});

// A request to reveal a section (the source notebook asks for "stash") opens its Details in layouts a and c, selects its tab in b.
it.each(["a"] as const)("layout %s: a reveal request opens the stash section's Details", (layout) => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={() => undefined} sections={{ stash: <p>Izmišljena ostava</p> }} />));
  const section = host.querySelector<HTMLDetailsElement>('details[data-rail-section="stash"]')!;
  expect(section.open).toBe(false);
  act(() => { requestRevealSection("stash"); });
  expect(section.open).toBe(true);
});

it.each(["a"] as const)("layout %s: a reveal request draws a section the person hid, and opens it", (layout) => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout={layout} settings={null} onJump={() => undefined} parts={{ hideParts: ["stash"] }}
    sections={{ stash: <p>Izmišljena ostava</p> }} />));
  expect(host.querySelector('details[data-rail-section="stash"]')).toBeNull();
  act(() => { requestRevealSection("stash"); });
  expect(host.querySelector<HTMLDetailsElement>('details[data-rail-section="stash"]')?.open).toBe(true);
});

// Layout c (prototype `railC`): the lower parts are rows; a reveal request opens that part as a page with "‹ Sva poglavlja".
it("layout c: a reveal request opens the stash as a page of its own and the back button returns to the chapters", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="c" settings={null} onJump={() => undefined} sections={{ stash: <p>Izmišljena ostava</p> }} />));
  expect(host.querySelector("[data-rail-subpage]")).toBeNull();
  expect(host.querySelector('button[data-rail-section="stash"]')).not.toBeNull();
  act(() => { requestRevealSection("stash"); });
  const page = host.querySelector("[data-rail-subpage]")!;
  expect(page.textContent).toContain("Izmišljena ostava");
  expect(page.querySelector("h2.rsub")?.textContent).toBe(t.leftSections.stash);
  act(() => { page.querySelector<HTMLButtonElement>("button.rback")!.click(); });
  expect(host.querySelector("[data-rail-subpage]")).toBeNull();
});

it("layout b: a reveal request for a hidden section adds its tab and selects it", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="b" settings={null} onJump={() => undefined} parts={{ hideParts: ["stash"] }}
    sections={{ stash: <p>Izmišljena ostava</p> }} />));
  const stash = () => [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((tab) => tab.textContent === t.leftSections.stash);
  expect(stash()).toBeUndefined();
  act(() => { requestRevealSection("stash"); });
  expect(stash()?.getAttribute("aria-selected")).toBe("true");
});

it("layout b: a reveal request selects the stash tab again after the person went elsewhere", () => {
  const host = twoChapters();
  act(() => root!.render(<LeftPanel layout="b" settings={null} onJump={() => undefined} sections={{ stash: <p>Izmišljena ostava</p> }} />));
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