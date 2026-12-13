// @vitest-environment jsdom
// P0 (okvir): the shell over stand-in chapters. Invented work only.
import { act, createElement as h } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { chaptersOf, readingKey } from "./model";
import { okvirMessages as t } from "./messages.hr";
import { alatiMessages as a } from "../alati/messages.hr";
import OkvirShell, { type OkvirShellProps } from "./OkvirShell";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as { CSS?: { escape: (s: string) => string } }).CSS ??= { escape: (s: string) => s };

const CHAPTERS = chaptersOf(
  [
    { id: "h1", heading: true, text: "Prvo poglavlje" }, { id: "p1", heading: false, text: "Prvi odlomak rada." },
    { id: "h2", heading: true, text: "Drugo poglavlje" }, { id: "p2", heading: false, text: "Drugi odlomak rada." },
  ],
  [{ id: "h1", level: 1, text: "Prvo poglavlje" }, { id: "h2", level: 1, text: "Drugo poglavlje" }], "Uvod");
const SUBMISSION = { student: "Student A", course: "Kolegij A", title: "Lokalni mediji", submittedAt: "20. 11. 2026. 10:00", dueAt: "30. 11. 2026. 23:59", late: false };

let host: HTMLElement; let root: Root;
const memory = () => { const d = new Map<string, string>(); return { data: d, store: { getItem: (k: string) => d.get(k) ?? null, setItem: (k: string, v: string) => void d.set(k, v) } }; };

function mount(over: Partial<OkvirShellProps> = {}) {
  const m = memory();
  const onOtherView = vi.fn();
  act(() => root.render(h(OkvirShell, { documentId: "rad-a", version: 3, chapters: CHAPTERS, state: "ready", submission: SUBMISSION, onOtherView, liveHref: "/x", store: m.store, ...over })));
  return { m, onOtherView };
}
const button = (label: string | RegExp) => [...host.querySelectorAll("button")].find((b) => (typeof label === "string" ? b.textContent === label || b.getAttribute("aria-label") === label : label.test(`${b.textContent} ${b.getAttribute("aria-label")}`)))!;

beforeEach(() => { host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); });

describe("OkvirShell", () => {
  it("shows the mast, the meta line, the cover and the text of every chapter", () => {
    mount();
    expect(host.textContent).toContain(t.viewWork);
    expect(host.textContent).toContain(t.version(3));
    expect(host.textContent).toContain(t.wordsOf(6));
    expect(host.textContent).toContain(t.chaptersOf(2));
    expect(host.querySelector("h1")?.textContent).toBe("Lokalni mediji");
    expect(host.textContent).toContain("Drugi odlomak rada.");
  });

  it("the cover names the kind of work, the author and the faculty, and the chapter titles are numbered", () => {
    mount({ submission: { ...SUBMISSION, kind: "Završni rad", faculty: "Fakultet A" } });
    expect(host.querySelector("em")?.parentElement?.textContent).toContain("Završni rad");
    expect(host.textContent).toContain("Fakultet A");
    expect(host.textContent).not.toContain("Autor rada");
    expect([...host.querySelectorAll("h2")].map((e) => e.textContent)).toEqual(expect.arrayContaining(["1. Prvo poglavlje", "2. Drugo poglavlje"]));
    mount();
    expect(host.textContent).toContain(t.coverKicker);
  });

  it("the logo and Predani rad lead back to the list and are not drawn as a link without one", () => {
    mount({ listHref: "/nastavnik/moji-kolegiji" });
    expect(host.querySelector(`a[href="/nastavnik/moji-kolegiji"]`)?.getAttribute("aria-label")).toBe(t.backToList);
    expect(host.textContent).toContain(t.brandName);
    mount();
    expect(host.querySelector(`a[href="/nastavnik/moji-kolegiji"]`)).toBeNull();
  });

  it("marks a chapter read, shows progress and keeps it in the teacher's own store", () => {
    const { m } = mount();
    expect(host.textContent).toContain(t.progressOf(0, 2));
    act(() => button(`${t.markRead}: Prvo poglavlje`).click());
    expect(host.textContent).toContain(t.progressOf(1, 2));
    expect(JSON.parse(m.data.get(readingKey("rad-a", 3))!).read).toEqual(["h1"]);
  });

  it("remembers the exact paragraph and offers to resume from it", () => {
    const { m } = mount();
    act(() => button(t.paragraphMark).click());
    expect(JSON.parse(m.data.get(readingKey("rad-a", 3))!).at).toBe("p1");
    act(() => button(t.bookmark).click());
    expect(host.querySelector('[role="dialog"]')?.textContent).toContain(t.bookmarkContinue);
    expect(host.querySelector('[role="dialog"]')?.textContent).toContain("Prvi odlomak rada.");
    act(() => button(t.bookmarkRemove).click());
    expect(JSON.parse(m.data.get(readingKey("rad-a", 3))!).at).toBeNull();
  });

  it("opens the bookmark dialog empty and closes it with Escape", () => {
    mount();
    act(() => button(t.bookmark).click());
    expect(host.querySelector('[role="dialog"]')?.textContent).toContain(t.bookmarkNothing);
    expect(host.querySelector('[role="dialog"]')?.textContent).toContain(t.bookmarkFine);
    act(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); });
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it("draws the timeline of sent versions in the rail, the last one opening O predaji", () => {
    mount({ versions: [{ n: 1, at: "10. 11. 2026." }, { n: 2, at: "20. 11. 2026." }] });
    const line = host.querySelector('[role="group"]')!;
    expect(line.textContent).toContain("V1");
    expect(line.textContent).toContain("V2");
    act(() => (line.querySelectorAll("button")[1] as HTMLButtonElement).click());
    expect(host.textContent).toContain(t.receiptHeading);
  });

  it("hands Usporedba and the other views to the existing review when no part fills them", () => {
    const { onOtherView } = mount();
    act(() => button(t.viewCompare).click());
    expect(onOtherView).toHaveBeenCalledWith("usporedba");
    act(() => button(t.tools).click());
    act(() => button(t.moreReplay).click());
    expect(onOtherView).toHaveBeenCalledWith("reprodukcija");
    act(() => button(a.downloads.open).click());
    act(() => button(new RegExp(`^${a.downloads.work}`)).click());
    expect(onOtherView).toHaveBeenCalledWith("izvoz");
  });

  it("shows O predaji inside the shell and never the missing parts", () => {
    mount();
    act(() => button(t.viewReceipt).click());
    expect(host.textContent).toContain(t.receiptHeading);
    expect(host.textContent).toContain("Student A");
    expect(host.textContent).not.toContain(t.review);
  });

  it("draws the slots only when a part supplies them", () => {
    mount({ slots: { margin: (p) => h("em", { "data-margin": p.id }, "m"), review: { open: (_c, close) => h("div", { role: "dialog" }, h("button", { onClick: close }, "Zatvori osvrt")) }, tools: () => h("i", { "data-tools": "" }) } });
    expect(host.querySelectorAll("[data-margin]").length).toBe(2);
    expect(host.querySelector("[data-tools]")).not.toBeNull();
    act(() => button(t.review).click());
    expect(host.querySelector('[role="dialog"]')).not.toBeNull();
    act(() => button("Zatvori osvrt").click());
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it("says plainly when there is no text", () => {
    mount({ chapters: [], state: "none" });
    expect(host.textContent).toContain(t.emptyWork);
  });
});
