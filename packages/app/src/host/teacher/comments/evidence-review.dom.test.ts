// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { afterEach, expect, it } from "vitest";

type Screen = {
  render(context: object): string;
  mount(context: object): void;
  firstText(context: object, next: object): boolean | undefined;
  action(context: object, command: string, button: HTMLElement): void;
};

afterEach(() => document.body.replaceChildren());

function review() {
  const root = document.createElement("div");
  document.body.append(root);
  const screens = new Map<string, Screen>();
  const env = vm.createContext({ GLYPHS: {}, document });
  env.window = env;
  const load = (name: string) => vm.runInContext(
    readFileSync(join(import.meta.dirname, "../../../../public/studio60/studio", name), "utf8"), env);
  load("core.js");
  env.D30.register = (name: string, screen: Screen) => screens.set(name, screen);
  load("evidence.js");
  let tool: Screen;
  const blocks: { id: string; kind: string; heading: string; text: string }[] = [];
  const ctx = {
    key: "live", host: "mentor", teacher: true, privateReview: true, imported: false, frozen: true,
    data: {}, ui: {}, blocks, root, uid: () => "table",
    args: {} as { block?: string; sid?: string },
    go(name: string, args = {}) {
      ctx.args = args;
      if (name === "calculations") return;
      tool = screens.get(name)!;
      ctx.refresh();
    },
    refresh() { root.innerHTML = tool.render(ctx); tool.mount(ctx); },
  };
  ctx.go("values");
  const click = (key: string, match = "") => {
    const button = root.querySelector<HTMLElement>(`[data-do="ev-${key}"]${match}`)!;
    tool.action(ctx, button.dataset.do!, button);
  };
  const field = (key: string) => root.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("#ev-" + key)!;
  return { ctx, click, field, root, firstText: (key = "live") => tool.firstText(ctx, { key, blocks: [
    { id: "p1", kind: "p", heading: "Nalazi", text: "Ukupno 52." },
    { id: "p2", kind: "p", heading: "Nalazi", text: "Nakon 17 dana." },
  ] }) };
}

it("offers the first private import from both tools and returns focus to the opener", () => {
  const { ctx, click, field, root } = review();
  for (const screen of ["values", "evidence"]) {
    ctx.go(screen);
    expect(root.querySelector("[data-await-first-text]")).not.toBeNull();
    expect(root.textContent).toContain("privatnu provjeru");
    expect(root.querySelector("[data-do=ev-audit]")).not.toBeNull();
    click("add-table");
    expect(root.querySelector("[data-await-first-text]")).toBeNull();
    expect(document.activeElement).toBe(field("name"));
    click("cancel");
    expect(document.activeElement).toBe(root.querySelector("[data-do=ev-add-table]"));
  }
  ctx.imported = true;
  ctx.refresh();
  expect(root.querySelector("[data-do=ev-add-table]")).toBeNull();
});

it("keeps the private cell and paragraph selected across the table overview without implicitly linking them", () => {
  const { ctx, click, field, root } = review();
  ctx.blocks.push({ id: "p1", kind: "p", heading: "Uvod", text: "Ukupno 52." },
    { id: "p2", kind: "p", heading: "Nalazi", text: "Mjerenje od 17 dana." });
  ctx.refresh();
  expect(root.querySelector("[data-await-first-text]")).toBeNull();
  click("add-table");
  expect(document.activeElement).toBe(field("paragraph"));
  field("name").value = "Mjerenja";
  field("raw").value = "Skupina;Trajanje\nA;52\nB;17";
  click("confirm-table");
  click("cell", '[data-r="1"]');
  field("pid").value = "p2";
  field("pid").dispatchEvent(new Event("change"));
  click("evidence");
  expect(field("attach").value).toBe("p2");
  click("values");
  expect(field("value").value).toBe("17");
  expect(field("pid").value).toBe("p2");
  expect(root.querySelector("[data-do=ev-unlink]")).toBeNull();
});

it.each(["import", "values", "evidence"])("adds the first real paragraph to %s without replacing draft fields", (screen) => {
  const { ctx, click, field, root, firstText } = review();
  click("add-table");
  field("name").value = "Mjerenja";
  field("raw").value = "Skupina;Trajanje\nA;52\nB;17";
  if (screen !== "import") {
    click("confirm-table");
    if (screen === "evidence") click("evidence");
  }
  const input = field(screen === "import" ? "raw" : screen === "values" ? "value" : "set");
  if (screen === "values") input.value = "53";
  input.focus();
  const data = JSON.stringify(ctx.data);
  const control = screen === "import" ? "paragraph" : screen === "values" ? "pid" : "attach";
  expect(firstText("other")).toBe(false);
  expect(field(control)).toBeNull();
  expect(firstText()).toBe(false);
  expect(document.activeElement).toBe(input);
  expect(field(control).querySelectorAll("option")).toHaveLength(2);
  if (screen === "import") {
    expect(input.value).toContain("B;17");
    field("paragraph").value = "p2";
    field("paragraph").dispatchEvent(new Event("input"));
    input.dispatchEvent(new Event("input"));
    ctx.refresh();
    expect(field("paragraph").value).toBe("p2");
    expect(field("raw").value).toContain("B;17");
  }
  if (screen === "values") {
    expect(input.value).toBe("53");
    field("pid").value = "p2";
    field("pid").dispatchEvent(new Event("change"));
    expect(field("token").textContent).toContain("17");
  }
  expect(root.querySelector("[data-do=ev-unlink]")).toBeNull();
  expect(JSON.stringify(ctx.data)).toBe(data);
});

it("opens the linked private cell from an evidence node, ignoring stale anchors and unrelated cells", () => {
  const { ctx, click, field, root } = review();
  ctx.blocks.push({ id: "p1", kind: "p", heading: "Nalazi", text: "Ukupno 52." },
    { id: "p2", kind: "p", heading: "Ostalo", text: "Preostalo 17." });
  const table = { headers: ["Oznaka", "Broj"], rows: [["A", "17"], ["B", "53"]], blocks: [] };
  const link = { pid: "p1", token: "52", right: ".", c: 1 };
  Object.assign(ctx.data, { research: {
    sets: [{ ...table, id: "first", name: "Prva" }, { ...table, id: "second", name: "Druga" }],
    links: [
      { ...link, id: "old", sid: "first", r: 0, left: "Prije " },
      { ...link, id: "other", sid: "second", r: 1, pid: "p2", left: "Preostalo ", token: "17" },
      { ...link, id: "current", sid: "second", r: 1, left: "Ukupno " },
    ],
    terms: { teacher: [], student: [] }, log: [],
  } });
  const saved = JSON.stringify(ctx.data);
  ctx.refresh();
  expect(field("value").value).toBe("17");
  ctx.go("evidence", { block: "p1" });
  expect(field("set").value).toBe("second");
  click("values");
  expect(field("value").value).toBe("53");
  expect(field("pid").value).toBe("p1");
  expect(root.textContent).toContain("52 → 53");
  click("calculate");
  expect(ctx.args).toEqual({ sid: "second", block: "p1" });
  ctx.blocks.pop();
  ctx.go("evidence", { block: "p2" });
  click("values");
  expect(field("value").value).toBe("53");
  expect(root.textContent).toContain("Provjeri vezu");
  expect(JSON.stringify(ctx.data)).toBe(saved);
});

it("carries an explicit attachment into the number picker without moving a saved cell anchor", () => {
  const { ctx, click, field, firstText } = review();
  const table = { id: "data", name: "Mjerenja", headers: ["Oznaka", "Broj"],
    rows: [["A", "52"], ["B", "17"]], blocks: ["p1"] };
  const anchor = { id: "saved", sid: "data", r: 0, c: 1, pid: "p1", token: "52", left: "Ukupno ", right: "." };
  const links = [{ ...anchor }];
  Object.assign(ctx.data, { research: { sets: [table], links, terms: { teacher: [], student: [] }, log: [] } });
  ctx.go("evidence");
  firstText();
  field("attach").value = "p2";
  click("attach");
  expect(table.blocks).toEqual(["p1", "p2"]);
  click("values");
  expect(field("pid").value).toBe("p2");
  expect(field("token").textContent).toContain("17");
  click("calculate");
  expect(ctx.args.block).toBe("p1");
  ctx.go("values");
  click("cell", '[data-r="1"]');
  click("calculate");
  expect(ctx.args.block).toBe("p2");
  expect(links).toEqual([anchor]);
});
