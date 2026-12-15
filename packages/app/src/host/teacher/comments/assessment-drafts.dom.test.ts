// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { afterEach, expect, it, vi } from "vitest";

type Screen = {
  firstText(context: object, next?: object): boolean;
  render(context: object): string;
  mount(context: object): (() => void) | undefined;
  action(context: object, command: string, button: HTMLElement): void;
};

afterEach(() => document.body.replaceChildren());

function review(name = "rubric") {
  const root = document.createElement("div");
  document.body.append(root);
  const screens = new Map<string, Screen>();
  const events = new EventTarget();
  const env = vm.createContext({ GLYPHS: {}, window: events });
  const load = (file: string) => vm.runInContext(
    readFileSync(join(import.meta.dirname, "../../../../public/studio60/studio", file), "utf8"), env);
  load("core.js");
  const discussion = { available: true, submitted: false, topics: [] };
  env.window.D30.register = (key: string, screen: Screen) => screens.set(key, screen);
  env.window.D30.host = { discussion: () => discussion };
  load("assessment.js");
  const screen = screens.get(name)!;
  let id = 0;
  let cleanup: (() => void) | undefined;
  const c = {
    host: "mentor", key: "test-work", teacher: true, privateReview: true, title: "Test", version: "",
    uid: () => String(++id), data: {}, ui: {}, blocks: [] as object[], selected: "", root,
    refresh: vi.fn(() => c.redraw()),
    redraw() {
      cleanup?.();
      root.innerHTML = screen.render(c);
      cleanup = screen.mount(c);
    },
  };
  c.refresh();
  const field = (key: string) => root.querySelector<HTMLInputElement | HTMLTextAreaElement>("#as-" + key)!;
  const click = (key: string, button = root.querySelector<HTMLElement>(`[data-do="as-${key}"]`)!) =>
    screen.action(c, "as-" + key, button);
  const firstText = (next?: object) => screen.firstText(c, next);
  const receive = () => {
    discussion.available = false;
    events.dispatchEvent(new Event("studio-discussion"));
  };
  return { c, firstText, field, click, receive };
}

it("allows a first paragraph to refresh an idle blind review, standards and rubric", () => {
  for (const name of ["blind", "standards", "rubric"]) {
    const { c, firstText } = review(name);
    expect(firstText()).toBe(true);
    c.blocks = [{ id: "p1", kind: "p", chapter: 1, heading: "Uvod", text: "Prvi odlomak." }];
    c.refresh();
    const target = { blind: "#as-blind-note", standards: "[data-do=as-discussion-share]", rubric: "[data-do=as-link]" }[name]!;
    expect(c.root.querySelector(target)).not.toBeNull();
  }
});

it("keeps a private criterion form on return and discards it on explicit cancellation", () => {
  const { c, firstText, field, click } = review();
  click("new");
  field("title").value = "Jasnoća";
  field("desc").value = "Opiši uzorak.";
  field("desc").dispatchEvent(new Event("input"));
  expect(firstText()).toBe(false);
  c.refresh();
  expect(field("title").value).toBe("Jasnoća");
  expect(field("desc").value).toBe("Opiši uzorak.");
  expect(JSON.stringify(c.data)).not.toContain("Opiši uzorak.");
  click("cancel");
  click("new");
  expect(field("title").value).toBe("");
  expect(field("desc").value).toBe("");
});

it("keeps an active rating explanation and the cursor across discussion updates", () => {
  const { c, firstText, field, receive } = review();
  const text = field("explain");
  text.focus();
  text.value = "Privatno mišljenje.";
  text.setSelectionRange(2, 6);
  expect(firstText()).toBe(false);
  receive();
  const next = field("explain");
  expect(next).not.toBe(text);
  expect(document.activeElement).toBe(next);
  expect(next.value).toBe("Privatno mišljenje.");
  expect([next.selectionStart, next.selectionEnd]).toEqual([2, 6]);
  expect(JSON.stringify(c.data)).not.toContain("Privatno mišljenje.");
});

it("offers the first paragraph without interrupting an active evaluation", () => {
  const { c, firstText, field, click } = review();
  const text = field("explain");
  text.focus();
  text.value = "Privatno mišljenje.";
  text.setSelectionRange(3, 5);
  const blocks = [{ id: "p1", kind: "p", chapter: 1, heading: "Uvod", text: "Tekst." }];
  expect(firstText({ key: "other", blocks })).toBe(false);
  expect(field("rubric-block")).toBeNull();
  expect(firstText({ key: c.key, blocks })).toBe(false);
  expect(document.activeElement).toBe(text);
  expect([text.selectionStart, text.selectionEnd]).toEqual([3, 5]);
  expect(field("rubric-block").value).toBe("p1");
  expect(c.root.querySelector("[data-do=as-discussion-invite]")).not.toBeNull();
  text.dispatchEvent(new Event("input"));
  click("link");
  expect(field("paragraph").value).toBe("p1");
  expect(field("explain").value).toBe("Privatno mišljenje.");
});

it("keeps focus on a mobile criterion switch and a rating during a discussion update", () => {
  const { c, field, receive } = review();
  const chooser = c.root.querySelector<HTMLSelectElement>("#as-choose")!;
  chooser.focus();
  chooser.selectedIndex = 1;
  chooser.dispatchEvent(new Event("change"));
  expect(document.activeElement).toBe(field("choose"));
  expect(field("choose").value).toBe(chooser.value);
  const rating = c.root.querySelector<HTMLInputElement>("input[name=as-rating]")!;
  rating.focus();
  rating.click();
  receive();
  expect(document.activeElement).toBe(c.root.querySelector("input[name=as-rating]:checked"));
});

it("updates the privacy instructions in place on first text and keeps unavailable comments unavailable", () => {
  for (const available of [true, false]) {
    const { c, firstText, click, field, receive } = review();
    if (!available) receive();
    click("assessment-info", document.createElement("button"));
    const panel = c.root.querySelector("#as-info")!;
    expect(panel.textContent).toContain(available ? "Za komentar je potreban odlomak" : "Razgovor trenutačno nije dostupan");
    const blocks = [{ id: "p1", kind: "p", chapter: 1, text: "Tekst." }];
    expect(firstText({ key: c.key, blocks })).toBe(false);
    expect(document.activeElement).toBe(panel);
    expect(panel.textContent).toContain(available ? "Odaberi kriterij i odlomak" : "Razgovor trenutačno nije dostupan");
    expect(Boolean(field("rubric-block"))).toBe(available);
    expect(c.root.querySelectorAll("[data-do=as-link]")).toHaveLength(1);
  }
});

it("finds the paragraph from a blind draft across chapters and preserves the other draft", () => {
  const { c, field, click } = review("blind");
  c.blocks = [1, 2].map(chapter => ({ id: "p" + chapter, kind: "p", chapter, text: "Dio " + chapter }));
  c.refresh();
  field("blind-note").value = "Prvi osvrt";
  click("blind-draft");
  c.refresh.mockClear();
  click("after");
  field("blind-note").value = "Drugi osvrt";
  field("blind-note").dispatchEvent(new Event("input"));
  const action = c.root.querySelector<HTMLElement>(".as-entry [data-do=as-blind-pick]")!;
  action.focus();
  click("blind-pick", action);
  expect(document.activeElement).toBe(c.root.querySelector(".as-blind-line[aria-pressed=true]"));
  expect(c.selected).toBe("p1");
  click("after");
  expect(field("blind-note").value).toBe("Drugi osvrt");
  expect(c.refresh).not.toHaveBeenCalled();
});

it("keeps keyboard navigation on the newest private blind draft after saving", () => {
  const { c, click, field } = review("blind");
  c.blocks = [{ id: "p1", chapter: 1, kind: "p", text: "Odlomak" }];
  c.refresh();
  for (const text of ["Prvi osvrt", "Drugi osvrt"]) {
    field("blind-note").value = text;
    c.root.querySelector<HTMLElement>("[data-do=as-blind-draft]")!.focus();
    click("blind-draft");
    const newest = c.root.querySelector(".as-entry")!;
    expect(newest.textContent).toContain(text);
    expect(document.activeElement).toBe(newest.querySelector("[data-do=as-blind-pick]"));
    expect(field("blind-note").value).toBe("");
  }
});

it("keeps keyboard focus on the active passage when navigating the blind review", () => {
  const { c, click } = review("blind");
  c.blocks = [1, 2, 2].map((chapter, i) => ({ id: "p" + i, kind: "p", chapter, text: "Dio " + i }));
  c.refresh();
  const badge = () => c.root.querySelector(".as-badge")!.textContent;
  const code = badge();
  const activate = (key: string, selector: string, target: string) => {
    const button = c.root.querySelector<HTMLElement>(selector)!;
    button.focus();
    click(key, button);
    expect(document.activeElement).toBe(c.root.querySelector(".as-blind-line[aria-pressed=true]"));
    expect(c.selected).toBe(target);
    expect(badge()).toBe(code);
  };
  activate("after", "[data-do=as-after]", "p1");
  activate("blind-pick", ".as-blind-line[data-id='2']", "p2");
  activate("before", "[data-do=as-before]", "p0");
});

it("keeps keyboard focus on the chosen criterion and moves to the first rating of a new round", () => {
  const { c, click } = review();
  Object.assign(c, { now: () => "12:00" });
  const button = c.root.querySelectorAll<HTMLElement>(".as-nav").item(1);
  button.focus();
  click("pick", button);
  expect(document.activeElement).toBe(c.root.querySelector(".as-nav[aria-pressed=true]"));
  c.root.querySelector<HTMLInputElement>("input[name=as-rating]")!.click();
  c.root.querySelector<HTMLElement>("[data-do=as-submit]")!.focus();
  click("submit");
  expect(document.activeElement?.textContent).toBe("Dopuniti");
  const next = c.root.querySelector<HTMLElement>("[data-do=as-round]")!;
  next.focus();
  click("round", next);
  expect(document.activeElement).toBe(c.root.querySelector("input[name=as-rating]"));
  expect(c.root.querySelector("input[name=as-rating]:checked")).toBeNull();
});

it("keeps unsaved rubric edits separate from a new criterion across desktop and mobile navigation", () => {
  const { c, field, click } = review();
  const pick = (index: number) => click("pick", c.root.querySelectorAll<HTMLElement>(".as-nav").item(index));
  const select = (index: number) => {
    const chooser = c.root.querySelector<HTMLSelectElement>("#as-choose")!;
    chooser.selectedIndex = index;
    chooser.dispatchEvent(new Event("change"));
  };
  const draft = (text: string) => {
    field("title").value = text;
    field("desc").value = text + " – opis";
    field("desc").dispatchEvent(new Event("input"));
  };
  c.refresh.mockClear();
  click("edit");
  draft("Prvi nacrt");
  pick(1);
  click("edit");
  expect(field("title").value).toBe("Istraživačko pitanje");
  draft("Drugi nacrt");
  click("new");
  expect(field("title").value).toBe("");
  draft("Novi nacrt");
  select(0);
  click("edit");
  expect(field("title").value).toBe("Prvi nacrt");
  expect(field("desc").value).toBe("Prvi nacrt – opis");
  click("cancel");
  click("edit");
  expect(field("title").value).toBe("Metoda i uzorak");
  select(1);
  click("edit");
  expect(field("title").value).toBe("Drugi nacrt");
  expect(c.refresh).not.toHaveBeenCalled();
  expect(JSON.stringify(c.data)).not.toContain("nacrt");
  click("save-criterion");
  expect(JSON.stringify(c.data)).toContain("Drugi nacrt");
  expect(JSON.stringify(c.data)).not.toContain("Novi nacrt");
  click("new");
  expect(field("desc").value).toBe("Novi nacrt – opis");
  click("save-criterion");
  click("new");
  expect(field("title").value).toBe("");
});
