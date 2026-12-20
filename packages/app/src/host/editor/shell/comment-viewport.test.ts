// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { trackCommentViewport } from "./comment-viewport";

let stop: (() => void) | undefined;
afterEach(() => {
  stop?.();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function open(markup: string, phone = true) {
  vi.useFakeTimers();
  const viewport = Object.assign(new EventTarget(), { height: 440, offsetTop: 16, scale: 1 });
  vi.stubGlobal("visualViewport", viewport);
  vi.stubGlobal("innerHeight", 844);
  vi.stubGlobal("matchMedia", () => ({ matches: phone }));
  vi.stubGlobal("requestAnimationFrame", (fn: () => void) => window.setTimeout(fn, 16));
  vi.stubGlobal("cancelAnimationFrame", (id: number) => window.clearTimeout(id));
  document.body.innerHTML = markup;
  stop = trackCommentViewport();
  const field = document.querySelector("textarea")!;
  field.focus();
  return { viewport, field, sheet: document.querySelector<HTMLElement>("#sheet")! };
}

it.each([
  '<dialog open id="sheet"><section data-comments-root>',
  '<div data-review-drawer id="sheet"><section data-studio-comments>',
  '<dialog open><section data-studio-comments><dialog open id="sheet">',
])("follows the focused comment through rotation without moving its parent %s", (wrapper) => {
  const { field, sheet, viewport } = open(wrapper + '<div style="overflow-y:auto"><textarea>Odgovor</textarea><button>Pošalji</button></div>');
  const pane = field.parentElement!;
  Object.defineProperties(pane, { scrollHeight: { value: 500 }, clientHeight: { value: 120 } });
  pane.getBoundingClientRect = () => new DOMRect(0, 60, 200, 120);
  field.getBoundingClientRect = () => new DOMRect(0, 160, 180, 60);
  field.setSelectionRange(2, 4);
  vi.advanceTimersByTime(20);
  expect(pane.scrollTop).toBe(48);
  expect(sheet.style.getPropertyValue("--comment-top")).toBe("16px");
  expect(sheet.style.getPropertyValue("--comment-height")).toBe("440px");
  expect(document.querySelectorAll("[data-comment-viewport]")).toHaveLength(1);
  viewport.height = 156;
  viewport.offsetTop = 42;
  window.dispatchEvent(new Event("resize"));
  vi.advanceTimersByTime(20);
  expect(sheet.dataset.commentViewport).toBe("short");
  expect(sheet.style.getPropertyValue("--comment-top")).toBe("42px");
  expect(document.activeElement).toBe(field);
  expect([field.value, field.selectionStart, field.selectionEnd]).toEqual(["Odgovor", 2, 4]);
  pane.querySelector("button")!.focus();
  vi.advanceTimersByTime(20);
  expect(sheet.dataset.commentViewport).toBe("short");
  viewport.height = 844;
  viewport.offsetTop = 0;
  viewport.dispatchEvent(new Event("resize"));
  vi.advanceTimersByTime(20);
  expect(sheet.dataset.commentViewport).toBeUndefined();
  expect(sheet.style.getPropertyValue("--comment-height")).toBe("");
});

it("releases the sheet when zooming or leaving the editor", () => {
  const { sheet, viewport } = open('<dialog open id="sheet"><div data-comments-root><textarea></textarea></div></dialog>');
  vi.advanceTimersByTime(20);
  expect(sheet.dataset.commentViewport).toBe("normal");
  viewport.scale = 1.5;
  viewport.dispatchEvent(new Event("scroll"));
  vi.advanceTimersByTime(20);
  expect(sheet.dataset.commentViewport).toBeUndefined();
  viewport.scale = 1;
  viewport.dispatchEvent(new Event("resize"));
  stop?.();
  vi.advanceTimersByTime(20);
  expect(sheet.dataset.commentViewport).toBeUndefined();
});

it.each([
  ["data-comments-root", false, ""], ["data-notes", true, ""], ["data-comments-root", true, "readonly"],
] as const)("ignores other surfaces and read-only input", (attribute, phone, mode) => {
  const { sheet } = open(`<dialog open id="sheet"><div ${attribute}><textarea ${mode}></textarea></div></dialog>`, phone);
  vi.advanceTimersByTime(20);
  expect(sheet.dataset.commentViewport).toBeUndefined();
});

it("reserves the teacher's sticky action bar below the active line", () => {
  const { field } = open('<dialog open id="sheet"><section data-studio-comments><form style="overflow-y:auto"><textarea></textarea><div style="position:sticky"><button type="submit">Dodaj komentar</button></div></form></section></dialog>');
  const form = field.closest("form")!;
  Object.defineProperties(form, { scrollHeight: { value: 620 }, clientHeight: { value: 300 } });
  form.getBoundingClientRect = () => new DOMRect(0, 60, 300, 300);
  field.getBoundingClientRect = () => new DOMRect(0, 245, 280, 100);
  form.querySelector("div")!.getBoundingClientRect = () => new DOMRect(0, 308, 280, 52);
  vi.advanceTimersByTime(20);
  expect(form.scrollTop).toBe(57);
});

it("keeps a growing plan instruction visible above the keyboard without moving the caret", () => {
  const { field, sheet, viewport } = open('<div data-revision-plan><dialog open id="sheet"><div style="overflow-y:auto"><textarea>Uputa</textarea></div></dialog></div>');
  const pane = field.parentElement!;
  Object.defineProperties(pane, { scrollHeight: { value: 610 }, clientHeight: { value: 240 } });
  pane.getBoundingClientRect = () => new DOMRect(0, 60, 300, 240);
  field.getBoundingClientRect = () => new DOMRect(0, 230 - pane.scrollTop, 280, 48);
  vi.advanceTimersByTime(20);
  expect(sheet.dataset.commentViewport).toBe("normal");
  expect(pane.scrollTop).toBe(0);
  field.value = "Uputa za izmjenu uvoda";
  field.setSelectionRange(6, 8);
  field.getBoundingClientRect = () => new DOMRect(0, 230 - pane.scrollTop, 280, 120);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  vi.advanceTimersByTime(20);
  expect(pane.scrollTop).toBe(58);
  viewport.height = 190;
  viewport.dispatchEvent(new Event("resize"));
  vi.advanceTimersByTime(20);
  expect(sheet.dataset.commentViewport).toBe("short");
  expect(document.activeElement).toBe(field);
  expect([field.value, field.selectionStart, field.selectionEnd]).toEqual(["Uputa za izmjenu uvoda", 6, 8]);
});

it.each(["student", "teacher"])("reveals the enabled action in a %s shared plan outside the thread list", role => {
  const { field, sheet } = open(`<dialog open id="sheet"><section data-role="${role}" style="overflow-y:auto">
    <details open data-position="1"><label><textarea>Odgovor</textarea></label>
    <div><button data-bare disabled>Prihvati</button><button data-bare>Pošalji</button></div></details></section></dialog>`);
  const pane = field.closest("section")!;
  Object.defineProperties(pane, { scrollHeight: { value: 600 }, clientHeight: { value: 260 } });
  pane.getBoundingClientRect = () => new DOMRect(0, 50, 300, 260);
  field.getBoundingClientRect = () => new DOMRect(0, 198, 250, 80);
  pane.querySelector("button:enabled")!.getBoundingClientRect = () => new DOMRect(0, 290, 240, 44);
  vi.advanceTimersByTime(20);
  expect(sheet.dataset.commentViewport).toBe("normal");
  expect(pane.scrollTop).toBe(32);
  expect(document.activeElement).toBe(field);
});

it("follows a mentor reply after the action row wraps, then releases the listener", () => {
  const { field } = open('<dialog open id="sheet"><section data-studio-comments><form style="overflow-y:auto"><textarea></textarea><button type="submit">Odgovori</button></form></section></dialog>');
  const form = field.closest("form")!;
  Object.defineProperties(form, { scrollHeight: { value: 480 }, clientHeight: { value: 300 } });
  form.getBoundingClientRect = () => new DOMRect(0, 60, 300, 300);
  field.getBoundingClientRect = () => new DOMRect(0, 235, 280, 80);
  vi.advanceTimersByTime(20);
  form.querySelector("button")!.getBoundingClientRect = () => new DOMRect(0, 330, 260, 44);
  field.dispatchEvent(new Event("input", { bubbles: true }));
  vi.advanceTimersByTime(20);
  expect(form.scrollTop).toBe(22);
  stop?.();
  field.dispatchEvent(new Event("input", { bubbles: true }));
  vi.advanceTimersByTime(20);
  expect(form.scrollTop).toBe(22);
});
