// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import { expect, it, vi } from "vitest";

// Use the shipped templates, event handlers and markup, supplying a teacher snapshot
// in place of the iframe transport. All text here belongs to invented test data.
type Screen = {
  render(context: object): string;
  mount(context: object): () => void;
  action(context: object, command: string, button: HTMLElement): void;
};
const blocks = [
  Object.freeze({ id: "p1", kind: "p", heading: "Uvod", text: "Pretpostavljamo da je udio < 25 %." }),
  Object.freeze({ id: "p2", kind: "p", heading: "Rezultati", text: "Izmjereni udio je 21 %." }),
] as const;

function review(data = {}, options = {}) {
  const root = document.createElement("div");
  const comment = vi.fn();
  const pick = vi.fn();
  const jump = vi.fn();
  const screens = new Map<string, Screen>();
  const env = vm.createContext({ GLYPHS: {}, requestAnimationFrame: () => 0 });
  env.window = env;
  const load = (name: string) => vm.runInContext(
    readFileSync(join(import.meta.dirname, "../../../../public/studio60/studio", name), "utf8"), env);
  load("core.js");
  env.D30.register = (name: string, screen: Screen) => screens.set(name, screen);
  load("reasoning.js");
  const tool = screens.get("hypotheses")!;
  let cleanup: (() => void) | undefined;
  const context = {
    host: "mentor", teacher: true, privateReview: true, title: "Ogledni udjeli", version: "V2",
    data, ui: {}, blocks, selected: "p1", root, comment, jump, pick, now: () => "12. 12. 2026.", ...options,
    refresh() {
      cleanup?.();
      root.innerHTML = tool.render(context);
      cleanup = tool.mount(context);
    },
  };
  context.refresh();
  const click = (name: string) => {
    const button = root.querySelector<HTMLElement>(`[data-do="rg-${name}"]`)!;
    tool.action(context, button.dataset.do!, button);
  };
  const input = (key: string) => root.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("#rg-" + key)!;
  const fill = (key: string, value: string) => {
    const el = input(key);
    el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  return { root, click, input, fill, comment, jump, pick, data };
}

it("keeps the teacher's notes with each hypothesis and hands only the explicit question to the verified comment form", () => {
  const page = review();
  expect(page.input("block")).toBeNull();
  page.click("review-add");
  page.click("review-cancel");
  expect(page.input("block")).toBeNull();
  page.click("review-add");
  page.click("review-mark");
  expect(page.root.textContent).toContain(blocks[0].text);
  page.fill("block", "p2");
  expect(page.root.querySelector(".rg-picked")?.textContent).toBe(blocks[1].text);
  page.fill("private", "Samo za mene.");
  page.fill("question", "Kako ste mjerili udio?");
  page.click("review-save");
  expect(page.comment).not.toHaveBeenCalled();
  expect(page.input("question").value).toBe("Kako ste mjerili udio?");
  page.click("review-question");
  expect(page.comment).toHaveBeenCalledExactlyOnceWith("p1", "Kako ste mjerili udio?");
  page.click("review-add");
  page.click("review-mark");
  expect(page.input("private").value).toBe("");
  expect(page.input("question").value).toBe("");
  page.fill("private", "Druga bilješka.");
  page.click("review-save");
  const state = JSON.stringify(page.data);
  expect(state).not.toContain("Kako ste mjerili udio?");
  expect(state).not.toContain(blocks[0].text);
  const reopened = review(JSON.parse(state));
  expect(reopened.input("private").value).toBe("Druga bilješka.");
  reopened.click("review-open");
  expect(reopened.input("private").value).toBe("Samo za mene.");
  expect(reopened.input("block").value).toBe("p2");
  reopened.click("jump");
  expect(reopened.jump).toHaveBeenCalledExactlyOnceWith("p1");
});

it("keeps an orphan note private when its paragraph vanishes and offers no question on an imported copy", () => {
  const page = review();
  page.click("review-add");
  page.click("review-mark");
  page.fill("private", "Privatno.");
  page.click("review-save");
  const reopened = review(page.data, { blocks: [blocks[1]] });
  expect(reopened.input("private").value).toBe("Privatno.");
  expect(reopened.input("question")).toBeNull();
  expect(reopened.root.querySelector("[data-do=rg-jump]")).toBeNull();
  const empty = review({}, { blocks: [] });
  empty.click("review-add");
  expect(empty.root.querySelector("[data-do=rg-review-mark]")).toBeNull();
  expect(empty.root.textContent).toContain("Nema dostupnih odlomaka");
  expect(review({}, { imported: true }).root.querySelector("[data-do=rg-review-mark]")).toBeNull();
  const sample = review({}, { demo: true, privateReview: false });
  expect(sample.root.textContent).toContain("Polazište istraživanja");
  expect(sample.root.querySelector("[data-do=rg-review-mark]")).toBeNull();
});
