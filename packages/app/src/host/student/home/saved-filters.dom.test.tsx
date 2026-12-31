// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it } from "vitest";
import { notePagePerson } from "../../../../../../src/client/page-person.ts";
import { ReturnContext } from "../../shared/return-state";
import { SavedFilters } from "./SavedFilters";
import { filterKey, readFilters, useTaskDisplay } from "./saved-filters";
import type { Options } from "./TaskViews";

const who = "a".repeat(64);
const other = "b".repeat(64);
const initial: Options = { mode: "Popis", sort: "", type: "", course: "", deadline: "" };
const old = { name: "Prvi", course: "Osnove", deadline: "", type: "" };
const second = { ...old, name: "Drugi", course: "Vježbe", instructor: "Ogledni nastavnik" };

function Menu() {
  const [value, apply] = useTaskDisplay(initial);
  return <><output>{value.course}/{value.instructor}</output><SavedFilters value={value} apply={apply} preview={() => {}}>{() => null}</SavedFilters>
    <button onClick={() => apply(initial)}>Reset</button></>;
}

afterEach(() => { notePagePerson(null); localStorage.clear(); });

it("preserves old entries, switches the default, restores Back and isolates accounts", () => {
  localStorage.setItem(filterKey(who), JSON.stringify([old, second]));
  const host = document.createElement("div");
  const root = createRoot(host);
  const visits = new Map<string, Map<string, unknown>>();
  const open = (key: string) => act(() => {
    root.render(<ReturnContext.Provider value={visits}><Menu key={key} /></ReturnContext.Provider>);
  });
  const click = (name: string, index = 0) => act(() => {
    [...host.querySelectorAll("button")].filter(button => button.textContent === name)[index]!.click();
  });
  const value = () => host.querySelector("output")!.textContent;
  try {
    open("initial");
    act(() => notePagePerson(who));
    click("Postavi kao zadano");
    expect(value()).toBe("/");
    open("return");
    expect(value()).toBe("/");
    visits.clear();
    open("fresh");
    expect(value()).toBe("Osnove/");
    click("Postavi kao zadano");
    expect(readFilters(who).filter(entry => entry.preferred).map(entry => entry.name)).toEqual(["Drugi"]);
    visits.clear();
    open("new");
    expect(value()).toBe("Vježbe/Ogledni nastavnik");
    click("Reset");
    open("back");
    expect(value()).toBe("/");
    act(() => notePagePerson(other));
    expect(host.textContent).not.toContain("Vježbe");
    expect(readFilters(who)).toEqual([]);
    act(() => notePagePerson(who));
    expect(value()).toBe("Vježbe/Ogledni nastavnik");
    click("Ukloni zadano");
    expect(readFilters(who).some(entry => entry.preferred)).toBe(false);
    click("Postavi kao zadano", 1);
    click("Obriši", 1);
    click("Potvrdi brisanje");
    visits.clear();
    open("deleted");
    expect(value()).toBe("/");
    expect(readFilters(who).map(entry => entry.name)).toEqual(["Prvi"]);
  } finally { act(() => root.unmount()); }
});

it("retains the active grid across all screenshot widths and still switches saved device defaults on a fresh visit", async () => {
  const { writeDefaults } = await import("./display-preferences");
  const width = Object.getOwnPropertyDescriptor(window, "innerWidth")!;
  const resize = (next: number) => act(() => {
    Object.defineProperty(window, "innerWidth", { configurable: true, value: next });
    window.dispatchEvent(new Event("resize"));
  });
  const host = document.createElement("div");
  const root = createRoot(host);
  function Layout() {
    const [value, apply] = useTaskDisplay(initial);
    return <button data-view={value.mode} data-size={value.size} onClick={() =>
      apply({ ...value, mode: "Mreža", size: "Zbijeno", sort: "Po nazivu" })}>{value.sort}</button>;
  }
  const view = () => host.querySelector("button")!;
  try {
    notePagePerson(who);
    resize(390);
    act(() => root.render(<Layout key="current" />));
    expect(view().dataset.view).toBe("Popis");
    act(() => view().click());
    for (const w of [320,390,600,601,640,641,768,820,899,900,1024,1180,1210,1211,1366,1440,1920,390]) {
      resize(w);
      expect(view().dataset.view, String(w)).toBe("Mreža");
      expect(view().dataset.size).toBe("Zbijeno");
      expect(view().textContent).toBe("Po nazivu");
    }
    expect(writeDefaults(who, {}, { mobitel: { mode: "Popis" }, tablet: { mode: "Tablica" } })).toBe(true);
    act(() => root.render(<Layout key="next" />));
    expect(view().dataset.view).toBe("Popis");
    resize(820);
    expect(view().dataset.view).toBe("Tablica");
    resize(390);
    expect(view().dataset.view).toBe("Popis");
  } finally {
    act(() => root.unmount());
    Object.defineProperty(window, "innerWidth", width);
  }
});
