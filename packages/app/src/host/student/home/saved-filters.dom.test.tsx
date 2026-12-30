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
  return <><output>{value.course}/{value.instructor}</output><SavedFilters value={value} apply={apply} />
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
