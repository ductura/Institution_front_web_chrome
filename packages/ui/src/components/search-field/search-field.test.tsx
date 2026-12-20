// @vitest-environment jsdom
import axe from "axe-core";
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SearchField, type SearchFieldGroup, type SearchFieldProps } from "./SearchField";
import { foldDiacritics, highlightMatch, hrCount, hrPlural, matchesIgnoringDiacritics, stepActive } from "./search-field-logic";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  root = null;
  host?.remove();
  host = null;
});

const FORMS = ["zadatak", "zadatka", "zadataka"] as const;
const TASKS = [["Esej o metodologiji", "Metodologija"], ["Kratki ispit iz sintakse", "Lingvistika"], ["Analiza teksta", "Lingvistika"]] as const;

/** Mounts the field with a small filter on top, the way a page uses it. */
function Page(props: Partial<SearchFieldProps> & { withPanel?: boolean }) {
  const { withPanel, ...rest } = props;
  const [q, setQ] = useState("");
  const hits = TASKS.filter(([title]) => matchesIgnoringDiacritics(title, q));
  const groups: SearchFieldGroup[] = [{ id: "z", title: "Zadaci", items: hits.map(([title, course]) => ({ id: title, label: highlightMatch(title, q), detail: course })) }];
  return <SearchField label="Traži zadatke" value={q} onChange={setQ} resultCount={hits.length}
    countText={(n) => hrCount(n, FORMS)} suggestions={withPanel ? groups : undefined} onSelectSuggestion={rest.onSelectSuggestion} {...rest} />;
}

function mount(node: React.ReactNode) {
  host = document.createElement("div");
  document.body.append(host);
  const r = createRoot(host);
  root = r;
  act(() => r.render(node));
  return host;
}
const input = () => host!.querySelector("input")!;
const clearButton = () => host!.querySelector<HTMLButtonElement>('button[aria-label="Obriši upit"]')!;
const lens = () => host!.querySelector<HTMLButtonElement>('button[aria-label="Otvori traženje"]')!;
const count = () => host!.querySelector("[aria-live=polite]")!.textContent;
const options = () => [...host!.querySelectorAll('[role="option"]')];

function type(text: string) {
  act(() => {
    const el = input();
    el.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, text);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
function key(name: string, target: Element = input()) {
  act(() => { target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true })); });
}

describe("search field helpers", () => {
  it("uses the Croatian plural: 1 zadatak, 2-4 zadatka, 5+ zadataka", () => {
    expect([0, 1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111].map((n) => hrPlural(n, FORMS))).toEqual([
      "zadataka", "zadatak", "zadatka", "zadatka", "zadataka", "zadataka", "zadataka", "zadataka", "zadatak", "zadatka", "zadataka", "zadatak", "zadataka"]);
    expect(hrCount(3, FORMS)).toBe("3 zadatka");
  });

  it("ignores case and diacritics, including đ", () => {
    expect(foldDiacritics("Čaša ĐAK")).toBe("casa dak");
    expect(matchesIgnoringDiacritics("Kratki ispit iz sintakse", "SINTAKSE")).toBe(true);
    expect(matchesIgnoringDiacritics("Učenje", "ucenje")).toBe(true);
    expect(matchesIgnoringDiacritics("Esej", "")).toBe(true);
    expect(matchesIgnoringDiacritics("Esej", "xyz")).toBe(false);
  });

  it("marks the first match and wraps round at both ends of the options", () => {
    expect(highlightMatch("Esej", "")).toBe("Esej");
    expect(highlightMatch("Esej", "zz")).toBe("Esej");
    expect([stepActive(-1, 3, 1), stepActive(2, 3, 1), stepActive(0, 3, -1), stepActive(-1, 3, -1), stepActive(0, 0, 1)]).toEqual([0, 0, 2, 2, -1]);
  });
});

describe("SearchField", () => {
  it("shows no count without a query, then the Croatian count while typing (aria-live polite)", () => {
    mount(<Page />);
    expect(count()).toBe("");
    type("esej");
    expect(count()).toBe("1 zadatak");
    type("a");
    expect(count()).toBe("2 zadatka");
    type("");
    expect(count()).toBe("");
  });

  it("clears with the × button and keeps focus in the field", () => {
    mount(<Page />);
    type("esej");
    expect(clearButton().disabled).toBe(false);
    act(() => clearButton().click());
    expect(input().value).toBe("");
    expect(document.activeElement).toBe(input());
    expect(clearButton().disabled).toBe(true);
  });

  it("keeps its own value when uncontrolled, so a GET form still submits it", () => {
    mount(<form><SearchField label="Traži" name="q" defaultValue="abc" /></form>);
    expect(input().value).toBe("abc");
    expect(new FormData(host!.querySelector("form")!).get("q")).toBe("abc");
    type("xyz");
    expect(input().value).toBe("xyz");
  });

  it("Escape clears the query first and closes the panel second", () => {
    mount(<Page withPanel />);
    type("esej");
    expect(input().getAttribute("aria-expanded")).toBe("true");
    key("Escape");
    expect(input().value).toBe("");
    expect(input().getAttribute("aria-expanded")).toBe("true");
    key("Escape");
    expect(input().getAttribute("aria-expanded")).toBe("false");
    expect(host!.querySelector('[role="listbox"]')).toBeNull();
  });

  it("compact: only the magnifier at rest, a click opens, it stays open with text, Escape on empty closes and focuses the magnifier", () => {
    vi.useFakeTimers();
    try {
      mount(<Page size="compact" />);
      const root = host!.firstElementChild!;
      expect(root.hasAttribute("data-open")).toBe(false);
      expect(input().hasAttribute("inert")).toBe(true);
      expect(lens().getAttribute("aria-expanded")).toBe("false");
      act(() => lens().click());
      act(() => { vi.runAllTimers(); });
      expect(root.hasAttribute("data-open")).toBe(true);
      expect(input().hasAttribute("inert")).toBe(false);
      type("esej");
      act(() => { lens().focus(); });
      expect(root.hasAttribute("data-open")).toBe(true);
      key("Escape", lens()); // not in the input: nothing happens
      expect(input().value).toBe("esej");
      act(() => input().focus());
      key("Escape");
      expect(input().value).toBe("");
      expect(root.hasAttribute("data-open")).toBe(true);
      key("Escape");
      expect(root.hasAttribute("data-open")).toBe(false);
      expect(document.activeElement).toBe(lens());
    } finally {
      vi.useRealTimers();
    }
  });

  it("panel: combobox with listbox, arrows move aria-activedescendant, Enter chooses", () => {
    const onSelect = vi.fn();
    mount(<Page withPanel onSelectSuggestion={onSelect} />);
    expect(input().getAttribute("role")).toBe("combobox");
    expect(input().getAttribute("aria-expanded")).toBe("false");
    act(() => input().focus());
    type("a");
    const listbox = host!.querySelector('[role="listbox"]')!;
    expect(input().getAttribute("aria-expanded")).toBe("true");
    expect(input().getAttribute("aria-controls")).toBe(listbox.id);
    expect(options()).toHaveLength(2);
    expect(input().hasAttribute("aria-activedescendant")).toBe(false);
    key("ArrowDown");
    expect(input().getAttribute("aria-activedescendant")).toBe(options()[0]!.id);
    expect(options()[0]!.getAttribute("aria-selected")).toBe("true");
    key("ArrowDown");
    key("ArrowDown"); // wraps to the first
    expect(input().getAttribute("aria-activedescendant")).toBe(options()[0]!.id);
    key("ArrowUp"); // and back to the last
    expect(input().getAttribute("aria-activedescendant")).toBe(options()[1]!.id);
    key("Enter");
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0]![0].id).toBe("Analiza teksta");
    expect(host!.querySelector('[role="listbox"]')).toBeNull();
  });

  it("keeps the active suggestion visible when arrows wrap, without moving input focus", () => {
    mount(<Page withPanel />);
    act(() => input().focus());
    const first = options()[0]!;
    const last = options()[2]!;
    first.scrollIntoView = vi.fn();
    last.scrollIntoView = vi.fn();
    key("ArrowUp");
    expect(last.scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
    key("ArrowDown");
    expect(first.scrollIntoView).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(input());
  });

  it("with no hit the panel says so and offers one quiet action; choosing it closes the panel", () => {
    const onAction = vi.fn();
    mount(<Page withPanel emptyText="Nema kolegija." emptyAction={{ label: "Upiši ga kodom", onSelect: onAction }} />);
    type("zzz");
    const action = host!.querySelector<HTMLButtonElement>("button[class*=emptyAction]")!;
    expect(host!.textContent).toContain("Nema kolegija.");
    expect(action.textContent).toBe("Upiši ga kodom");
    expect(host!.querySelector('[role="listbox"]')).toBeNull();
    act(() => action.click());
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(host!.querySelector("button[class*=emptyAction]")).toBeNull();
  });

  it("the action is not drawn while there are hits, and Escape in the panel returns to the field", async () => {
    const parentKey = vi.fn();
    mount(<div onKeyDown={parentKey}><Page withPanel emptyText="Nema." emptyAction={{ label: "Upiši ga kodom", onSelect: () => undefined }} /></div>);
    type("analiza");
    expect(host!.querySelector("button[class*=emptyAction]")).toBeNull();
    type("zzz");
    const action = host!.querySelector<HTMLButtonElement>("button[class*=emptyAction]")!;
    action.focus();
    key("Escape", action);
    expect(parentKey).not.toHaveBeenCalled();
    expect(host!.querySelector("button[class*=emptyAction]")).toBeNull();
    expect(document.activeElement).toBe(input());
    type("zzzz");
    const check = await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
    expect(check.violations.map((v) => v.id)).toEqual([]);
  });
  it("without suggestions it stays a plain search box", () => {
    mount(<Page />);
    expect(input().getAttribute("type")).toBe("search");
    expect(input().hasAttribute("role")).toBe(false);
    expect(input().hasAttribute("aria-controls")).toBe(false);
  });

  it("has no axe violation (field, compact and open panel)", async () => {
    const check = async () => (await axe.run(host!, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } })).violations.map((v) => v.id);
    mount(<Page />);
    expect(await check()).toEqual([]);
    act(() => root!.render(<Page size="compact" />));
    expect(await check()).toEqual([]);
    act(() => root!.render(<Page size="large" withPanel />));
    type("a");
    expect(await check()).toEqual([]);
  });
});

it("repositions floating suggestions as the phone keyboard opens and closes", () => {
  const viewport = Object.assign(new EventTarget(), { height: 720, offsetTop: 0 });
  vi.stubGlobal("visualViewport", viewport);
  vi.stubGlobal("innerWidth", 390);
  try {
    mount(<Page withPanel />);
    const field = input().parentElement!;
    Object.defineProperty(field, "offsetHeight", { value: 44 });
    field.getBoundingClientRect = () => new DOMRect(0, 210, 320, 44);
    act(() => input().focus());
    const list = host!.querySelector<HTMLElement>('[role="listbox"]')!;
    expect(list.hasAttribute("data-above")).toBe(false);
    viewport.height = 310;
    viewport.dispatchEvent(new Event("resize"));
    expect(list.hasAttribute("data-above")).toBe(true);
    expect(list.style.getPropertyValue("--sf-space")).toBe("196px");
    viewport.height = 720;
    viewport.dispatchEvent(new Event("resize"));
    expect(list.hasAttribute("data-above")).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});
