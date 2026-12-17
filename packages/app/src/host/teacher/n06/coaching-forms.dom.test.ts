// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { expect, it, vi } from "vitest";

type Screen = {
  render(context: object): string;
  mount(context: object): (() => void) | undefined;
  action(context: object, command: string, button: HTMLElement): void;
};
const blocks = [
  { id: "p1", kind: "p", heading: "Uvod", text: "Pitanje za rad." },
  { id: "p2", kind: "p", heading: "Metoda", text: "Metoda istraživanja." },
];

function review(name: string) {
  const root = document.createElement("div"), events = new EventTarget();
  const env = vm.createContext({ GLYPHS: {}, document,
    addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events) });
  env.window = env;
  const load = (file: string) => vm.runInContext(
    readFileSync(join(import.meta.dirname, "../../../../public/studio60/studio", file), "utf8"), env);
  load("core.js");
  const screens = new Map<string, Screen>();
  env.D30.register = (key: string, screen: Screen) => screens.set(key, screen);
  const feed = { available: true, submitted: false, topics: [] };
  env.D30.host = { discussion: () => feed };
  for (const file of ["coaching.js", "mentoring.js", "creative.js"]) load(file);
  const tool = screens.get(name)!;
  let cleanup: (() => void) | undefined;
  const context = {
    host: "mentor", teacher: true, privateReview: true, title: "Test", version: "V1",
    args: {} as { block?: string }, blocks, root, data: {}, ui: {}, selected: "p1", uid: () => "one", now: () => "Danas",
    comment: vi.fn(), go: vi.fn(), pick: vi.fn(), toast: vi.fn(),
    refresh: vi.fn(() => context.redraw()),
    redraw() {
      cleanup?.();
      root.innerHTML = tool.render(context);
      cleanup = tool.mount(context);
    },
  };
  const field = (key: string) => root.querySelector<HTMLInputElement>("#cc-" + key)!;
  function fill(key: string, value: string) {
    const input = field(key);
    input.value = value;
    input.dispatchEvent(new Event(input.tagName === "SELECT" ? "change" : "input"));
  }
  return { context, tool, field, fill, events, feed };
}

it.each(["defense", "hints", "coMentor", "lenses", "voice", "ink"])(
  "%s only requests a first paragraph refresh for the empty review", name => {
    const { tool, context } = review(name);
    expect(tool.render({ ...context, blocks: [] })).toContain("data-await-first-text");
    expect(tool.render(context)).not.toContain("data-await-first-text");
  });

it.each([
  ["defense", "question", "cancel-q"], ["hints", "hint-1", "hint-cancel"], ["coMentor", "lead", "pair-cancel"],
])("%s keeps the selected paragraph and private exercise until explicit cancellation", (name, key, cancel) => {
  const { context, tool, field, fill } = review(name);
  context.refresh();
  fill("anchor", "p2");
  fill(key, "Privatna priprema.");
  field(key).setSelectionRange(2, 8, "backward");
  field(key).scrollTop = 34;
  field(key).dispatchEvent(new Event("blur"));
  context.refresh();
  expect(field("anchor").value).toBe("p2");
  expect([field(key).selectionStart, field(key).selectionEnd, field(key).selectionDirection]).toEqual([2, 8, "backward"]);
  expect(field(key).scrollTop).toBe(34);
  expect(field(key).value).toBe("Privatna priprema.");
  expect(JSON.stringify(context.data)).not.toContain("Privatna priprema.");
  expect(context.comment).not.toHaveBeenCalled();
  tool.action(context, "cc-" + cancel, context.root);
  context.refresh();
  expect(field(key).value).toBe("");
});

it("a discussion update preserves the teacher's selection while composing a hint", () => {
  const { context, field, fill, events, feed } = review("hints");
  document.body.append(context.root);
  try {
    context.refresh();
    context.refresh.mockClear();
    const original = field("hint-1");
    fill("hint-1", "Prvi trag.");
    field("hint-1").focus();
    field("hint-1").setSelectionRange(2, 6);
    feed.available = false;
    events.dispatchEvent(new Event("studio-discussion"));
    expect(context.refresh).not.toHaveBeenCalled();
    expect(field("hint-1")).not.toBe(original);
    expect(field("hint-1").value).toBe("Prvi trag.");
    expect(document.activeElement).toBe(field("hint-1"));
    expect([field("hint-1").selectionStart, field("hint-1").selectionEnd]).toEqual([2, 6]);
  } finally { context.root.remove(); }
});

it("tabbing through a different paragraph leaves the original question intact", () => {
  const { context, field, fill } = review("defense");
  context.args.block = "p1";
  context.refresh();
  fill("question", "Što želiš dokazati?");
  context.args.block = "p2";
  context.refresh();
  expect(field("question").value).toBe("");
  field("question").dispatchEvent(new Event("blur"));
  context.args.block = "p1";
  context.refresh();
  expect(field("question").value).toBe("Što želiš dokazati?");
  expect(context.comment).not.toHaveBeenCalled();
});

it("a defense draft never follows replaced text even if the paragraph identifier stays the same", () => {
  const { context, field, fill } = review("defense");
  context.refresh();
  fill("question", "Što želiš dokazati?");
  context.blocks = blocks.map(block => ({ ...block, text: "Zamijenjen ulomak." }));
  context.refresh();
  expect(field("question").value).toBe("");
  expect(context.comment).not.toHaveBeenCalled();
});

it("a second mentor returns to the same selection in a private recommendation", () => {
  const { context, tool, field, fill } = review("coMentor");
  context.refresh();
  fill("partner", "Komentor");
  fill("topic", "Odabir metode");
  fill("lead", "Obrazloži odabir.");
  tool.action(context, "cc-pair-create", context.root);
  fill("view", "Novi prijedlog komentora.");
  field("view").setSelectionRange(3, 10, "backward");
  field("view").dispatchEvent(new Event("blur"));
  for (const role of ["lead", "second"]) {
    const button = context.root.querySelector<HTMLElement>(`[data-do="cc-side"][data-ccid="${role}"]`)!;
    tool.action(context, "cc-side", button);
    if (role === "lead") expect(field("view")).toBeNull();
  }
  expect(field("view").value).toBe("Novi prijedlog komentora.");
  expect([field("view").selectionStart, field("view").selectionEnd, field("view").selectionDirection]).toEqual([3, 10, "backward"]);
  expect(JSON.stringify(context.data)).not.toContain("Novi prijedlog komentora.");
});

it.each([{}, { text: "Pitanje za rad.", version: "V0" }, { text: "Pitanje za rad. Dodatak.", version: "V1" }])(
  "unverified readiness stays private even if an old action is triggered (%j)", snapshot => {
    const { context, tool } = review("readiness");
    const point = { id: "p", pid: "p1", focus: "Objasni uzorak.", status: "ready", comment: "Raniji osvrt.", ...snapshot };
    context.data = { coaching: { questions: [], ready: [point] } };
    context.redraw();
    expect(context.root.textContent).toContain("Raniji osvrt.");
    expect(context.root.textContent).toContain("Za provjeru");
    expect(context.root.querySelector("[data-do=cc-ready-ok],[data-do=cc-ready-invite]")).toBeNull();
    for (const cmd of ["cc-ready-invite", "cc-ready-ok", "cc-ready-again"]) tool.action(context, cmd, context.root);
    expect(context.comment).not.toHaveBeenCalled();
    expect(context.refresh).not.toHaveBeenCalled();
    expect(point.comment).toBe("Raniji osvrt.");
  });

it.each(["defense", "hints"])("%s compares both texts and keeps outdated exercises private", name => {
  const { context, tool } = review(name);
  const old = { id: "q", pid: "p1", text: "Raniji tekst.", version: "V1", turns: [] };
  const coaching = {
    ready: [], questions: [{ ...old, body: "Zašto?", altTurns: [] }],
    hints: [{ ...old, question: "Kako?", steps: ["Odabir."], task: "Primijeni." }],
  };
  context.data = { coaching };
  context.redraw();
  for (const label of ["Za provjeru", old.text, "Pitanje za rad."]) expect(context.root.textContent).toContain(label);
  expect(context.root.querySelector("[data-do=cc-new-ready],[data-do=cc-def-invite],[data-do=cc-hint-invite]")).toBeNull();
  if (name === "defense") tool.action(context, "cc-new-ready", context.root);
  expect(coaching.ready).toEqual([]);
  expect(context.comment).not.toHaveBeenCalled();
});

it("private readiness drafts stay with their own point even on the same paragraph", () => {
  const { context, tool, field, fill } = review("readiness");
  const point = { pid: "p1", text: "Pitanje za rad.", version: "V1", status: "practice" };
  const first = { ...point, id: "a", focus: "Objasni uzorak.", comment: "Raniji osvrt." };
  const second = { ...point, id: "b", focus: "Obrazloži metodu.", comment: "" };
  context.data = { coaching: { questions: [], ready: [first, second] } };
  const select = (id: string) => tool.action(context, "cc-ready-item",
    context.root.querySelector<HTMLElement>(`[data-do="cc-ready-item"][data-ccid="${id}"]`)!);
  context.redraw();
  fill("comment", "Nacrt o uzorku.");
  select("b");
  expect(field("comment").value).toBe("");
  fill("comment", "Nacrt o metodi.");
  select("a");
  expect(field("comment").value).toBe("Nacrt o uzorku.");
  expect(first.comment).toBe("Raniji osvrt.");
  expect(second.comment).toBe("");
  tool.action(context, "cc-ready-ok", context.root);
  expect(first.comment).toBe("Nacrt o uzorku.");
  expect(first.status).toBe("ready");
  select("b");
  expect(field("comment").value).toBe("Nacrt o metodi.");
  expect(JSON.stringify(context.data)).not.toContain("Nacrt o metodi.");
  expect(context.comment).not.toHaveBeenCalled();
});

it("a private whole-work note and a point comment survive each other's decisions independently", () => {
  const { context, tool, field, fill } = review("readiness");
  const point = { id: "a", pid: "p1", text: "Pitanje za rad.", version: "V1", focus: "Uzorak.", status: "practice", comment: "" };
  context.data = { coaching: { questions: [], ready: [point] } };
  context.redraw();
  fill("read-note", "Napomena o radu.");
  fill("comment", "Dopuni uzorak.");
  tool.action(context, "cc-ready-again", context.root);
  expect(field("read-note").value).toBe("Napomena o radu.");
  expect(JSON.stringify(context.data)).not.toContain("Napomena o radu.");
  fill("comment", "Drugi nacrt.");
  tool.action(context, "cc-read-ok", context.root);
  expect(context.data).toMatchObject({ coaching: { reading: { message: "Napomena o radu." } } });
  expect(field("read-note").value).toBe("");
  expect(field("comment").value).toBe("Drugi nacrt.");
  expect(point.comment).toBe("Dopuni uzorak.");
  expect(context.comment).not.toHaveBeenCalled();
});

it("private decisions and a student reply never exchange text when the discussion changes", () => {
  const { context, tool, field, fill, events, feed } = review("readiness");
  const point = { id: "a", pid: "p1", text: "Pitanje za rad.", version: "V1", focus: "Uzorak.", status: "practice", comment: "" };
  context.data = { coaching: { questions: [], ready: [point] } };
  const topic = {
    kind: "readiness", block: "p1", body: "Priprema za pregled\nKrug 1, V1\nUzorak.",
    quote: point.text, start: 0, number: 7, count: 1, replies: [{ role: "student", body: "Odgovor." }],
  };
  const update = (visible: boolean) => {
    Object.assign(feed, { topics: visible ? [topic] : [] });
    events.dispatchEvent(new Event("studio-discussion"));
  };
  context.redraw();
  fill("comment", "Privatno.");
  update(true);
  expect(field("comment").value).toBe("");
  const oldDecision = context.root.querySelector<HTMLElement>("[data-do=cc-ready-ok]")!;
  fill("comment", "Odgovor studentu.");
  update(false);
  expect(field("comment").value).toBe("Privatno.");
  tool.action(context, "cc-ready-ok", oldDecision);
  expect(point.comment).toBe("");
  expect(point.status).toBe("practice");
  update(true);
  expect(field("comment").value).toBe("Odgovor studentu.");
  expect(context.refresh).not.toHaveBeenCalled();
  expect(context.comment).not.toHaveBeenCalled();
});

it.each(["changed", "deleted"])("co-mentor decisions stay private after the passage is %s", change => {
  const { context, tool } = review("coMentor");
  const pair = { id: "pair", pid: "p1", text: "Pitanje za rad.", version: "V1", topic: "Uzorak",
    partner: "Komentor", lead: "Prijedlog mentora.", second: "Prijedlog komentora.", notes: [],
    author: "second", proposal: "Obrazloži odabir uzorka.", final: "" };
  context.data = { coaching: { pairs: [pair] } };
  const button = (cmd: string) => context.root.querySelector<HTMLElement>(`[data-do="cc-${cmd}"]`);
  const revised = change === "deleted" ? blocks.filter(b => b.id !== pair.pid) :
    blocks.map(b => b.id === pair.pid ? { ...b, text: b.text + " Novi završetak." } : b);

  context.redraw();
  const agree = button("agree")!;
  expect(agree).not.toBeNull();
  context.blocks = revised;
  context.redraw();
  expect(button("agree")).toBeNull();
  expect(context.root.textContent).toContain(pair.proposal);
  tool.action(context, "cc-agree", agree);
  expect(pair.final).toBe("");
  expect(context.refresh).not.toHaveBeenCalled();

  context.blocks = [...blocks].reverse();
  context.redraw();
  tool.action(context, "cc-agree", button("agree")!);
  expect(pair.final).toBe(pair.proposal);
  const transfer = button("pair-comment")!;
  expect(transfer).not.toBeNull();
  context.blocks = revised;
  context.redraw();
  expect(context.root.textContent).toContain(pair.final);
  expect(button("pair-comment")).toBeNull();
  tool.action(context, "cc-pair-comment", transfer);
  expect(context.comment).not.toHaveBeenCalled();

  context.blocks = blocks;
  context.redraw();
  tool.action(context, "cc-pair-comment", button("pair-comment")!);
  expect(context.comment).toHaveBeenCalledExactlyOnceWith(pair.pid, pair.final);
});

it("co-mentor history accepts matching legacy text but never guesses a missing passage or version", () => {
  const { context } = review("coMentor");
  const pair = { id: "pair", pid: "p1", topic: "Uzorak", partner: "Komentor", notes: [], final: "Uputa." };
  for (const [snapshot, allowed] of [
    [{ text: blocks[0]!.text }, true],
    [{ text: blocks[0]!.text, version: "" }, false],
    [{}, false],
  ] as const) {
    context.data = { coaching: { pairs: [{ ...pair, ...snapshot }] } };
    context.redraw();
    expect(context.root.textContent).toContain(pair.final);
    expect(!!context.root.querySelector("[data-do=cc-pair-comment]")).toBe(allowed);
  }
});

function agreementReview(...texts: string[]) {
  const view = review("coMentor");
  const { context, tool } = view;
  const pairs = texts.map((final, i) => ({
    id: "pair" + i, pid: "p1", text: blocks[0]!.text, topic: "Uzorak", partner: "Komentor", notes: [], final,
  }));
  context.data = { coaching: { pairs } };
  context.redraw();
  const act = (cmd: string, extra = "") => tool.action(context, "cc-" + cmd,
    context.root.querySelector<HTMLElement>(`[data-do="cc-${cmd}"]${extra}`)!);
  return { ...view, transfer: () => act("pair-comment"), select: (i: number) => act("pair", `[data-ccid="pair${i}"]`) };
}

it("a 2000-character agreement transfers in full without a second field", () => {
  const original = "ž".repeat(2000);
  const { context, field, transfer } = agreementReview(original);
  expect(field("short")).toBeNull();
  transfer();
  expect(context.comment).toHaveBeenCalledExactlyOnceWith("p1", original);
});

it.each([1, 2000])("a long agreement only transfers an explicit trimmed copy of %i characters", length => {
  const original = "a".repeat(2000) + "!";
  const { context, field, fill, transfer } = agreementReview(original);
  const saved = JSON.stringify(context.data);
  expect(field("short").value).toBe(original);
  transfer();
  expect(context.comment).not.toHaveBeenCalled();
  expect(field("short").value).toBe(original);
  fill("short", "   ");
  transfer();
  expect(context.comment).not.toHaveBeenCalled();
  const copy = "č".repeat(length);
  fill("short", " " + copy + " ");
  transfer();
  expect(context.comment).toHaveBeenCalledExactlyOnceWith("p1", copy);
  expect(JSON.stringify(context.data)).toBe(saved);
});

it("short drafts stay separate for identical agreements on the same passage", () => {
  const original = "x".repeat(3000);
  const { context, fill, field, transfer, select } = agreementReview(original, original);
  const saved = JSON.stringify(context.data);
  expect(field("short").value).toBe(original);
  fill("short", "Prva skraćena uputa.");
  select(1);
  expect(field("short").value).toBe(original);
  fill("short", "Druga skraćena uputa.");
  select(0);
  expect(field("short").value).toBe("Prva skraćena uputa.");
  select(1);
  expect(field("short").value).toBe("Druga skraćena uputa.");
  expect(context.comment).not.toHaveBeenCalled();
  transfer();
  expect(context.comment).toHaveBeenCalledExactlyOnceWith("p1", "Druga skraćena uputa.");
  expect(JSON.stringify(context.data)).toBe(saved);
  expect(context.refresh).not.toHaveBeenCalled();
});
