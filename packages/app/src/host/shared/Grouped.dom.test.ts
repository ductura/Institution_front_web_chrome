// @vitest-environment jsdom
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vitest";
import { Grouped } from "./Grouped";
import { ReturnContext } from "./return-state";
import { AppearanceProvider, parseAppearance } from "../settings/display/Appearance";

const NAMES: Record<string, string> = { flat: "Bez grupiranja", secondary: "Po statusu" };
/** Opens the grouping menu and picks a grouping, as the person does; "primary" is the first choice. */
async function chooseGrouping(host: HTMLElement, mode: string) {
  await act(async () => host.querySelector<HTMLButtonElement>('[aria-label^="Grupiranje:"]')!.click());
  const choices = Array.from(host.querySelectorAll<HTMLButtonElement>('[role=group][aria-label="Grupiranje"] button'));
  const pick = mode === "primary" ? choices[0]! : choices.find(button => button.textContent === NAMES[mode])!;
  await act(async () => pick.click());
}
const grouping = (host: HTMLElement) => host.querySelector('[aria-label^="Grupiranje:"]')?.getAttribute("aria-label");

it("keeps all entries closed by default, groups equal names by course ID and remembers flat view", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  localStorage.clear();
  const list = h(Grouped<string>, {
    items: ["a", "b", "a"],
    label: "Po kolegiju",
    scope: "demo",
    identity: (id) => id,
    by: () => "Kolegij",
    children: (items) => h("p", null, items.join("")),
  });
  await act(async () => root.render(list));
  expect(host.querySelectorAll('[aria-expanded=false]:not([aria-label^="Grupiranje:"])')).toHaveLength(2);
  expect(host.querySelectorAll("[hidden] p")).toHaveLength(2);
  await act(async () => Array.from(host.querySelectorAll("button")).find(button => button.textContent === "Proširi sve")!.click());
  expect(host.querySelectorAll("[hidden] p")).toHaveLength(0);
  await chooseGrouping(host, "flat");
  expect(host.querySelector("p")?.textContent).toBe("aba");
  await act(async () => root.render(null));
  await act(async () => root.render(list));
  expect(grouping(host)).toBe("Grupiranje: Bez grupiranja");
  await act(async () => root.unmount());
  localStorage.clear();
});
it("validates stored preferences without overwriting an existing theme", () => {
  expect(parseAppearance(null).theme).toBe("dark");
  expect(parseAppearance("{", "light").theme).toBe("light");
  expect(parseAppearance('{"look":"Glass","size":9,"face":"not-a-face"}')).toMatchObject({
    look: "Glass",
    size: 1,
    face: "Ductura",
  });
});

it("reopens a folded match when the same search target is chosen again", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const visits = new Map();
  const previous = history.state;
  const list = () => h(ReturnContext.Provider, { value: visits }, h(Grouped<string>, {
    items: ["Iva Đurić", "Iva Jurić"],
    label: "Po kolegiju",
    scope: "search",
    by: (item) => item,
    search: (item) => item,
    initialQuery: "duric iva",
    queryTrigger: {},
    children: (items) => h("p", null, items.join("")),
  }));
  await act(async () => root.render(list()));
  expect(host.querySelectorAll("p")).toHaveLength(1);
  await act(async () => host.querySelector<HTMLButtonElement>("button[aria-expanded=true]")!.click());
  expect(host.querySelector("[hidden] p")).not.toBeNull();
  await act(async () => root.render(null));
  await act(async () => root.render(list()));
  expect(host.querySelector("[hidden] p")).not.toBeNull();
  await act(async () => root.render(list()));
  expect(host.querySelector("[hidden] p")).toBeNull();
  await act(async () => root.unmount());
  history.replaceState(previous, "");
});

it("restores the Focus position on return and resets it for a new grouping", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const visits = new Map();
  const previous = history.state;
  const list = h(Grouped<string>, {
    items: ["A", "B", "C"],
    label: "Po kolegiju",
    scope: "focus",
    by: item => item,
    children: items => h("p", null, items.join("")),
  });
  const draw = (show: boolean) => act(async () => root.render(h(ReturnContext.Provider, { value: visits },
    h(AppearanceProvider, { children: show ? list : null }))));
  localStorage.setItem("ductura.appearance.v1", JSON.stringify({ look: "Focus" }));
  try {
    await draw(true);
    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Sljedeće"]')!.click());
    expect(host.querySelector("p")?.textContent).toBe("B");
    await draw(false);
    await draw(true);
    expect(host.querySelector("p")?.textContent).toBe("B");
    await chooseGrouping(host, "flat");
    expect(host.querySelector("p")?.textContent).toBe("A");
  } finally {
    await act(async () => root.unmount());
    localStorage.clear();
    history.replaceState(previous, "");
  }
});

it("keeps all words within one student's result on a multi-student card", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  await act(async () => root.render(h(Grouped<string>, {
    items: ["A", "B"],
    label: "Po kolegiju",
    scope: "search-rows",
    by: item => item,
    search: item => item === "A" ? ["Iva Horvat", "Tin Đurić"] : ["Iva Đurić"],
    initialQuery: "duric iva",
    children: items => h("p", null, items.join("")),
  })));
  expect(host.querySelector("p")?.textContent).toBe("B");
  expect(host.textContent).toContain("1 rezultat");
  await act(async () => root.unmount());
});

it("clears a failed search without resetting filters or grouping and restores focus", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(h(Grouped<string>, {
      items: ["Iva Horvat"],
      label: "Po statusu",
      scope: "empty-query",
      by: () => "Potvrđeni",
      filters: h("input", { type: "checkbox" }),
      search: item => item,
      initialQuery: "nepoznato",
      children: items => h("p", null, items.join("")),
    })));
    await chooseGrouping(host, "flat");
    await act(async () => host.querySelector<HTMLInputElement>("input[type=checkbox]")!.click());
    const field = host.querySelector<HTMLInputElement>("input[type=search]")!;
    const clear = Array.from(host.querySelectorAll("button")).find(button => button.textContent === "Izbriši upit");
    expect(clear).toBeDefined();
    await act(async () => clear!.click());
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe("");
    expect(grouping(host)).toBe("Grupiranje: Bez grupiranja");
    expect(host.querySelector<HTMLInputElement>("input[type=checkbox]")?.checked).toBe(true);
    expect(host.textContent).toContain("Iva Horvat");
    expect(host.textContent).not.toContain("Izbriši upit");
  } finally {
    await act(async () => root.unmount());
    localStorage.removeItem("ductura.group.empty-query");
    host.remove();
  }
});

it.each([false, true])("changes only visible groups and remembers each grouping separately (search %s)", async searching => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const draw = (items: string[]) => act(async () => root.render(h(Grouped<string>, {
    items, label: "Po kolegiju", scope: "subset", by: id => id,
    alternative: { label: "Po statusu", by: id => id },
    initialQuery: searching ? "ana" : "", search: () => "Ana",
    children: rows => h("p", null, rows.join("")),
  })));
  const switchMode = (mode: string) => chooseGrouping(host, mode);
  const toggleAll = () => act(async () => Array.from(host.querySelectorAll("button"))
    .find(button => /^(Proširi|Sažmi) sve$/.test(button.textContent ?? ""))!.click());
  const open = () => Array.from(host.querySelectorAll("button[aria-expanded=true] strong"), e => e.textContent);
  try {
    await draw(["A", "B"]);
    await act(async () => host.querySelector<HTMLButtonElement>('button[aria-expanded]:not([aria-label^="Grupiranje:"])')!.click());
    await draw(["B"]);
    await toggleAll();
    await draw(["A", "B"]);
    expect(open()).toEqual(searching ? [] : ["A", "B"]);
    await draw(["B"]);
    await toggleAll();
    await draw(["A", "B"]);
    expect(open()).toEqual(searching ? ["B"] : ["A"]);
    await switchMode("secondary");
    expect(open()).toEqual(searching ? ["A", "B"] : []);
    await toggleAll();
    await switchMode("flat");
    await switchMode("primary");
    expect(open()).toEqual(searching ? ["B"] : ["A"]);
  } finally {
    await act(async () => root.unmount());
    localStorage.removeItem("ductura.group.subset");
  }
});

it("keeps the corrected Focus position when a filtered list grows and offers local first/last keys", async () => {
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const draw = (items: string[]) => act(async () => root.render(h(AppearanceProvider, {
    children: h(Grouped<string>, {
      items, scope: "focus-filter", label: "Po statusu", by: id => id,
      children: rows => h("p", null, rows.join("")),
    }),
  })));
  const next = () => host.querySelector<HTMLButtonElement>('[aria-label="Sljedeće"]')!;
  localStorage.setItem("ductura.appearance.v1", JSON.stringify({ look: "Focus" }));
  try {
    await draw(["A", "B", "C"]);
    await act(async () => { next().click(); });
    await act(async () => next().click());
    expect(host.querySelector("p")?.textContent).toBe("C");
    await draw(["A"]);
    await draw(["A", "B", "C"]);
    expect(host.querySelector("p")?.textContent).toBe("A");
    next().focus();
    for (const [key, expected] of [["End", "C"], ["Home", "A"]] as const) {
      await act(async () => { next().dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })); });
      expect(host.querySelector("p")?.textContent).toBe(expected);
      expect(document.activeElement).toBe(next());
    }
  } finally {
    await act(async () => root.unmount());
    localStorage.removeItem("ductura.appearance.v1");
    host.remove();
  }
});

it("reuses filtered groups on toggle but refreshes them for new data", async () => {
  const host = document.createElement("div"), root = createRoot(host);
  let searches = 0, groupings = 0;
  const search = (value: string) => { searches++; return value; };
  const by = (value: string) => { groupings++; return value; };
  const draw = (items: string[]) => act(async () => root.render(h(Grouped<string>, {
    items, search, by, scope: "reuse", label: "Po kolegiju", initialQuery: "iva",
    children: values => h("p", null, values.join("")),
  })));
  await draw(["Iva", "Ana"]);
  const before = [searches, groupings];
  await act(async () => host.querySelector<HTMLButtonElement>("button[aria-expanded=true]")!.click());
  expect([searches, groupings]).toEqual(before);
  await draw(["Ivana"]);
  expect(host.querySelector("p")?.textContent).toBe("Ivana");
  await act(async () => root.unmount());
});
