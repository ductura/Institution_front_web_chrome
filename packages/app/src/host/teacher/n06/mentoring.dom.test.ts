// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { expect, it, vi } from "vitest";
import { topicPrefixes } from "../../studio-discussion";

type Screen = {
  render(context: object): string;
  mount(context: object): (() => void) | undefined;
  action(context: object, command: string, button: HTMLElement): void;
};
const blocks = [
  { id: "p1", kind: "p", heading: "Uvod", text: "Koje je pitanje?" },
  { id: "p2", kind: "p", heading: "Metoda", text: "Metoda odabira." },
  { id: "p3", kind: "p", heading: "Rezultati", text: "Nalaz bez razlike." },
];

function review(kind: "method" | "understanding", imported = false) {
  const root = document.createElement("div");
  const comment = vi.fn(), reply = vi.fn();
  const events = new EventTarget();
  const screens = new Map<string, Screen>();
  const env = vm.createContext({ GLYPHS: {}, document,
    addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events) });
  env.window = env;
  const load = (name: string) => vm.runInContext(
    readFileSync(join(import.meta.dirname, "../../../../public/studio60/studio", name), "utf8"), env);
  load("core.js");
  env.D30.register = (name: string, screen: Screen) => screens.set(name, screen);
  const target = kind === "method" ? blocks[1]! : blocks[0]!;
  const topic = { kind, block: target.id, quote: target.text, start: 0, body: "", number: 2, count: 1,
    closed: false, replies: [] as { role: string; body: string }[] };
  const feed = { available: true, submitted: false, topics: [] as typeof topic[] };
  env.D30.host = { discussion: () => feed, reply };
  load("mentoring.js");
  const tool = screens.get(kind)!;
  let cleanup: (() => void) | undefined;
  const context = {
    host: "mentor", teacher: true, privateReview: true, imported, version: "V2", data: {}, ui: {}, blocks,
    selected: "p1", root, comment, uid: () => "one", now: () => "12. 12. 2026.", toast: vi.fn(),
    refresh() {
      cleanup?.();
      root.innerHTML = tool.render(context);
      cleanup = tool.mount(context);
    },
  };
  context.refresh();
  const button = (cmd: string) => root.querySelector<HTMLElement>('[data-do="mn-' + cmd + '"]');
  const fill = (id: string, value: string) => {
    root.querySelector<HTMLInputElement>("#mn-" + id)!.value = value;
  };
  const click = (cmd: string) => tool.action(context, "mn-" + cmd, button(cmd)!);
  const update = () => events.dispatchEvent(new Event("studio-discussion"));
  const confirm = () => {
    expect(comment).toHaveBeenCalledOnce();
    expect(comment.mock.calls[0]![0]).toBe(target.id);
    topic.body = comment.mock.calls[0]![1];
    expect(topic.body.startsWith(topicPrefixes[kind])).toBe(true);
    feed.topics.push(topic);
    update();
  };
  return { root, data: context.data, fill, click, button, confirm, update, comment, reply, topic, feed };
}

it("keeps the assessment and later reflection private until an explicit, anchored assessment preview", () => {
  const p = review("method");
  p.fill("mq", "p1");
  for (const suffix of ["-first", "-to"]) {
    p.fill("mm" + suffix, "p2");
    p.fill("mr" + suffix, "p3");
  }
  p.click("parts-save");
  expect(p.root.textContent).not.toContain("Nalaz bez razlike.");
  p.fill("level", "ready");
  p.fill("review", "Odgovarajući odabir.");
  p.click("method-save");
  p.fill("after", "Privatni osvrt.");
  p.click("after");
  expect(p.comment).not.toHaveBeenCalled();
  p.click("method-share");
  p.confirm();
  expect(p.topic.body).toContain("Odgovarajući odabir.");
  expect(p.topic.body).not.toContain("Privatni osvrt.");
  p.fill("method-reply", "Dodatno pitanje.");
  p.topic.replies.push({ role: "student", body: "Osvrt studenta." });
  p.update();
  expect(p.root.textContent).toContain("Osvrt studenta.");
  expect(p.reply).not.toHaveBeenCalled();
  p.click("method-reply");
  expect(p.reply).toHaveBeenCalledExactlyOnceWith(p.topic, "Dodatno pitanje.");
  p.feed.submitted = true;
  p.update();
  expect(p.button("method-reply")).toBeNull();
  expect(JSON.stringify(p.data)).not.toContain("Osvrt studenta.");
});

it("keeps live reply edits with the mounted conversation, clearing only a confirmed preview", () => {
  const p = review("method");
  p.fill("mq", "p1");
  for (const suffix of ["-first", "-to"]) {
    p.fill("mm" + suffix, "p2");
    p.fill("mr" + suffix, "p3");
  }
  p.click("parts-save");
  p.fill("level", "ready");
  p.fill("review", "Odabir.");
  p.click("method-save");
  p.click("method-share");
  p.confirm();
  const reply = () => p.root.querySelector<HTMLTextAreaElement>("#mn-method-reply")!.value;
  p.fill("method-reply", "Prvi razgovor");
  p.feed.topics.push({ ...p.topic, number: 3, replies: [] });
  p.update();
  expect(reply()).toBe("");
  p.fill("method-reply", "Drugi razgovor");
  p.feed.topics.pop();
  p.update();
  expect(reply()).toBe("Prvi razgovor");
  p.click("method-reply");
  p.fill("method-reply", "Dopuna");
  p.topic.replies.push({ role: "teacher", body: "Prvi razgovor" });
  p.update();
  expect(reply()).toBe("Dopuna");
  p.click("method-reply");
  p.topic.replies.push({ role: "teacher", body: "Dopuna" });
  p.update();
  expect(reply()).toBe("");
  expect(p.reply).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(p.data)).not.toContain("Drugi razgovor");
});

it("invites without disclosing the teacher's text, previews each answer separately and honours deletion", () => {
  const p = review("understanding");
  p.fill("meaning", "Moje privatno mišljenje.");
  p.click("meaning-confirm");
  expect(p.comment).not.toHaveBeenCalled();
  p.click("meaning-invite");
  p.confirm();
  expect(p.topic.body).not.toContain("privatno");
  expect(p.button("meaning-share")).toBeNull();
  p.topic.replies.push({ role: "student", body: "Moje tumačenje\n<img>." });
  p.update();
  expect(p.root.querySelector(".mn-student")?.textContent).toContain("<img>.");
  expect(p.root.querySelector("img")).toBeNull();
  expect(p.reply).not.toHaveBeenCalled();
  p.click("meaning-share");
  expect(p.reply).toHaveBeenCalledExactlyOnceWith(p.topic, "Moje tumačenje\nMoje privatno mišljenje.");
  p.fill("next", "Novi korak.");
  p.click("meaning-next-note");
  expect(p.reply).toHaveBeenCalledOnce();
  p.click("meaning-publish");
  expect(p.reply).toHaveBeenLastCalledWith(p.topic, "Zajednička bilješka\nNovi korak.");
  expect(JSON.stringify(p.data)).not.toContain("<img>");
  p.topic.replies = [];
  p.update();
  expect(p.root.textContent).not.toContain("<img>");
  expect(p.button("meaning-publish")).toBeNull();
});

it("does not connect an imported document to the current work", () => {
  const p = review("understanding", true);
  p.fill("meaning", "Nacrt.");
  p.click("meaning-confirm");
  expect(p.button("meaning-invite")).toBeNull();
  expect(p.comment).not.toHaveBeenCalled();
});
