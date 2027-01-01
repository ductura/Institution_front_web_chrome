// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";

import { Story } from "./Story";
import { storyOf, type StoryDay } from "./story-rows";
import { storyMessages as t } from "./story.messages.hr";
import { recordLimitsMessages as limits } from "../../shared/record-limits/messages.hr";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("./story-rows", () => ({ storyOf: vi.fn() }));

const days: StoryDay[] = [
  { date: null, changes: 2, kinds: [], rows: [
    { row: "change", id: "c1", first: 1, last: 2, kind: "replace", annotation: null, evidence: "imported",
      place: { ordinal: 3, chapter: "Uvod" }, removed: "Lokva", inserted: "Kišni vrt" },
    { row: "gap", id: "g1", text: "Prekid.", note: "Zapis se nastavlja." },
  ] },
  { date: "15. 10. 2026.", changes: 1, kinds: [], rows: [
    { row: "change", id: "c3", first: 3, last: 3, kind: "restore", evidence: null, annotation: "Vraćena verzija 1 kao verzija 3",
      place: null, removed: "", inserted: "" },
  ] },
];

it("says the evidence of a day once and leaves a row without it its own words", () => {
  const change = (first: number, evidence: "observed" | null) => ({ row: "change" as const, id: `c${first}`, first, last: first,
    kind: "replace" as const, annotation: null, evidence, place: null, removed: "", inserted: "" });
  vi.mocked(storyOf).mockReturnValue([{ date: null, changes: 4, kinds: [], rows: [change(1, "observed"), change(2, "observed"), change(3, null), { ...change(4, null), unshared: { levels: undefined } }] }]);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    act(() => root.render(h(Story, { player: {} as Parameters<typeof storyOf>[0], sessions: [] })));
    for (const selector of ["details", "details details"]) act(() => {
      const details = host.querySelector<HTMLDetailsElement>(selector)!;
      details.open = true;
      details.dispatchEvent(new Event("toggle"));
    });
    expect(host.textContent!.split("Vrsta dokaza: opaženo.")).toHaveLength(2);
    expect(host.textContent).toContain(t.unlessRow);
    const rows = [...host.querySelectorAll("tbody tr")].map((row) => row.textContent);
    expect(rows.map((text) => text!.includes(t.noLevel))).toEqual([false, false, true, false]);
    expect(rows[3]).toContain("Razina dokaza nije zabilježena.");
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it("reads the table in order as paragraphs and prints all days with the limits for the current record only", () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const jump = vi.fn();
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  const render = (rows: StoryDay[]) => {
    vi.mocked(storyOf).mockReturnValue(rows);
    act(() => root.render(h(Story, { player: {} as Parameters<typeof storyOf>[0], sessions: [], onOpen: jump })));
  };
  const open = (details: HTMLDetailsElement) => act(() => {
    details.open = true;
    details.dispatchEvent(new Event("toggle"));
  });
  try {
    render(days);
    open(host.querySelector("details")!);
    expect(host.textContent).toContain(t.limit);
    open(host.querySelector<HTMLDetailsElement>("details details")!);
    expect(host.querySelectorAll("th[scope=col]")).toHaveLength(4);
    const imported = "Vrsta dokaza: uvezeno. U ovom zapisu nema podataka o nastanku sadržaja prije uvoza.";
    expect(host.querySelector("tbody td")?.textContent).toContain(imported);
    const first = host.querySelector<HTMLButtonElement>("th button")!;
    expect(first.getAttribute("aria-label")).toBe(t.jump(t.range(1, 2), 1, 2));
    act(() => first.click());
    expect(jump).toHaveBeenLastCalledWith(first, 1);
    const prose = host.querySelector<HTMLInputElement>("input[type=checkbox]")!;
    expect(prose.labels?.[0]?.textContent).toBe(t.prose);
    act(() => prose.click());
    expect(host.querySelector("table")).toBeNull();
    expect(host.querySelector("details details")!.textContent).toContain(
      `Promjene od 1 do 2. Izmjena. Odlomak\u00a03, Uvod. ${imported} Izbrisano: Lokva Dodano: Kišni vrt`);
    expect(host.textContent).not.toContain("Vraćena verzija");
    const link = host.querySelector<HTMLButtonElement>("strong button")!;
    act(() => link.click());
    expect(jump).toHaveBeenLastCalledWith(link, 1);
    expect(host.querySelectorAll("details details button")).toHaveLength(1);
    act(() => Array.from(host.querySelectorAll("button")).find(b => b.textContent === t.print)!.click());
    expect(print).toHaveBeenCalledOnce();
    const paper = document.querySelector("[data-story-paper]")!;
    expect(paper.querySelector("button")).toBeNull();
    expect(paper.textContent).toContain(t.limit);
    expect(paper.querySelector("table")).toBeNull();
    expect([...paper.querySelectorAll("section p")].map(p => p.textContent)).toEqual([
      expect.stringContaining("Kišni vrt"), "Prekid. Zapis se nastavlja.", expect.stringContaining("Promjena 3. Vraćena verzija 1 kao verzija 3"),
    ]);
    expect(paper.querySelector("section p")?.textContent).toContain(imported);
    expect(paper.querySelectorAll("section p")[2]?.textContent).not.toContain("Vrsta dokaza");
    expect(paper.lastElementChild?.matches("details[data-record-limits][open]")).toBe(true);
    expect(paper.lastElementChild?.textContent).toContain(limits.person);
    // Browsers need not fire afterprint before another submitted revision is selected.
    render(days.slice(0, 1));
    expect(document.querySelector("[data-story-paper]")).toBeNull();
    expect(print).toHaveBeenCalledOnce();
    expect(document.body.textContent).not.toContain("Vraćena verzija");
    act(() => { window.dispatchEvent(new Event("afterprint")); });
    expect(document.querySelector("[data-story-paper]")).toBeNull();
    act(() => prose.click());
    expect(host.querySelector("ins")?.textContent).toBe("Kišni vrt");
  } finally {
    act(() => root.unmount());
    host.remove();
    print.mockRestore();
  }
});

it("prints a chosen part with the same notes as the screen and keeps a break inside it", () => {
  const change = (first: number, evidence: "observed" | null = "observed") => ({ row: "change" as const, id: `c${first}`, first, last: first,
    kind: "replace" as const, annotation: null, evidence, place: null, removed: "", inserted: `tekst ${first}` });
  vi.mocked(storyOf).mockReturnValue([
    { date: "14. 10. 2026.", changes: 3, kinds: [], rows: [
      change(1), { row: "gap", id: "d2", declaredFor: ["c2", "c3"], text: "Prijava prije 2.", note: null }, change(2), change(3, null),
    ] },
    { date: "15. 10. 2026.", changes: 2, kinds: [], rows: [{ row: "gap", id: "g0", text: "Prekid.", note: null }, change(4),
      { row: "gap", id: "d5", declaredFor: ["c5"], text: "Prijava prije 5.", note: null }, change(5)] },
    { date: "16. 10. 2026.", changes: 1, kinds: [], rows: [change(6), { row: "gap", id: "g1", text: "Kraj zapisa.", note: null }] },
  ]);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const print = vi.spyOn(window, "print").mockImplementation(() => {});
  const button = (name: string) => Array.from(host.querySelectorAll("button")).find((b) => b.textContent === name)!;
  const box = (name: string) => Array.from(host.querySelectorAll("input")).find((i) => i.labels?.[0]?.textContent === name)!;
  const paper = () => document.querySelector("[data-story-paper]")!;
  const printed = () => { act(() => button(t.printPicked).click()); const text = paper().textContent!; act(() => { window.dispatchEvent(new Event("afterprint")); }); return text; };
  try {
    act(() => root.render(h(Story, { player: {} as Parameters<typeof storyOf>[0], sessions: [] })));
    act(() => { const d = host.querySelector("details")!; d.open = true; d.dispatchEvent(new Event("toggle")); });
    act(() => { for (const d of host.querySelectorAll<HTMLDetailsElement>("details details")) { d.open = true; d.dispatchEvent(new Event("toggle")); } });
    act(() => button(t.printPart).click());
    expect(button(t.printPicked).disabled).toBe(true);
    const firstDay = host.querySelector("table")!;
    expect(firstDay.textContent!.split("Vrsta dokaza: opaženo.")).toHaveLength(3);
    expect(host.querySelector("[role=status]")!.textContent).toBe(t.pickHint);
    act(() => box(t.range(3, 3)).click());
    const day = box(t.pickDay("14. 10. 2026."));
    expect([day.checked, day.indeterminate]).toEqual([false, true]);
    expect(host.querySelector("[role=status]")!.textContent).toBe(t.picked(1, 6));
    // The row keeps the note it has on screen, and nothing outside the choice comes along.
    let text = printed();
    expect(text).toContain(t.partNote(1, 6));
    expect(text).not.toContain("Vrsta dokaza: opaženo.");
    expect(text).toContain("Prijava prije 2.");
    expect(text).not.toContain("tekst 2");
    expect(text).not.toContain("Prijava prije 5.");
    expect(text).toContain(t.noLevel);
    expect(text).not.toContain("Prekid.");
    expect(text).not.toContain("tekst 4");
    expect(text).toContain(limits.person);
    act(() => box(t.range(2, 2)).click());
    expect(printed().split("Prijava prije 2.")).toHaveLength(2);
    act(() => box(t.range(2, 2)).click());
    act(() => box(t.range(4, 4)).click());
    expect(printed()).toContain("Prekid.");
    act(() => box(t.pickDay("16. 10. 2026.")).click());
    text = printed();
    expect(text).toContain("Kraj zapisa.");
    expect(text).toContain(t.partDay("16. 10. 2026.", 1, 1));
    // As text without a table the same choice stays.
    act(() => box(t.prose).click());
    expect(host.querySelector("table")).toBeNull();
    expect(box(t.changes(3, 3)).checked).toBe(true);
    text = printed();
    expect(paper()).toBeNull();
    expect(text).toContain(t.noLevel);
    expect(text).toContain("tekst 6");
    expect(text).toContain("Prijava prije 2.");
    expect(text).toContain("Prijava prije 5.");
    expect(text).not.toContain("tekst 5");
    // A non-blocking print dialog may not deliver afterprint before
    // the reader cancels the selection. It must not expand to the full work.
    act(() => button(t.printPicked).click());
    expect(paper().textContent).not.toContain("tekst 5");
    const count = print.mock.calls.length;
    act(() => box(t.changes(2, 2)).click());
    expect(paper()).toBeNull();
    expect(print).toHaveBeenCalledTimes(count);
    act(() => button(t.printPicked).click());
    expect(print).toHaveBeenCalledTimes(count + 1);
    expect(paper().textContent).toContain("tekst 2");
    expect(paper().textContent).not.toContain("tekst 5");
    act(() => button(t.cancel).click());
    expect(paper()).toBeNull();
    expect(print).toHaveBeenCalledTimes(count + 1);
    expect(host.querySelectorAll("input[type=checkbox]")).toHaveLength(1);
    expect(button(t.print)).toBeDefined();
  } finally {
    act(() => root.unmount());
    host.remove();
    print.mockRestore();
  }
});

it("opens the last recorded state of a dated day separately from the beginning of a grouped row", () => {
  const change = (first: number, last: number): StoryDay["rows"][number] => ({
    row: "change", id: `c${first}`, first, last, kind: "replace", annotation: null, evidence: null, place: null, removed: "", inserted: "Lišće",
  });
  vi.mocked(storyOf).mockReturnValue([
    { date: "31. 12. 2026.", changes: 6, kinds: [], rows: [
      change(1, 3), { row: "gap", id: "d4", text: "Prijava prije 4.", note: null, declaredFor: ["c4"] },
      change(4, 6), { row: "gap", id: "g1", text: "Prekid.", note: null },
    ] },
    { date: "1. 1. 2027.", changes: 1, kinds: [], rows: [change(7, 7)] },
    { date: null, changes: 2, kinds: [], rows: [change(8, 9)] },
    { date: "3. 1. 2027.", changes: 0, kinds: [], rows: [{ row: "gap", id: "g2", text: "Prekid.", note: null }] },
  ]);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const jump = vi.fn();
  const player = {} as Parameters<typeof storyOf>[0];
  const open = (d: HTMLDetailsElement) => act(() => { d.open = true; d.dispatchEvent(new Event("toggle")); });
  const button = (text: string) => Array.from(host.querySelectorAll("button")).find(b => b.textContent === text)!;
  const label = "Otvori rad nakon posljednje zabilježene promjene za ";
  try {
    act(() => root.render(h(Story, { player, sessions: [], onOpen: jump })));
    open(host.querySelector("details")!);
    for (const day of host.querySelectorAll<HTMLDetailsElement>("details details")) open(day);
    for (const prose of [false, true]) {
      if (prose) act(() => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
      const row = button(prose ? t.changes(4, 6) : t.range(4, 6));
      act(() => row.click());
      expect(jump).toHaveBeenLastCalledWith(row, 4);
      for (const [date, last] of [["31. 12. 2026.", 6], ["1. 1. 2027.", 7]] as const) {
        const end = button(label + date);
        expect(end).toBeDefined();
        act(() => end.click());
        expect(jump).toHaveBeenLastCalledWith(end, last);
      }
      expect(host.textContent!.split(label)).toHaveLength(3);
      expect(host.textContent).toContain("Prijava prije 4.");
    }
    act(() => button(t.printPart).click());
    expect(host.querySelector("details details button")).toBeNull();
    act(() => button(t.cancel).click());
    act(() => root.render(h(Story, { player, sessions: [] })));
    expect(host.querySelector("details details button")).toBeNull();
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});
