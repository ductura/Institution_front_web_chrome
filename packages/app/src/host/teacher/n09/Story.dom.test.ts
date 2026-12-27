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
  vi.mocked(storyOf).mockReturnValue([{ date: null, changes: 3, kinds: [], rows: [change(1, "observed"), change(2, "observed"), change(3, null)] }]);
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
    expect(rows.map((text) => text!.includes(t.noLevel))).toEqual([false, false, true]);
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
