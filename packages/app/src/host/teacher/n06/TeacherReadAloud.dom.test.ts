// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { TeacherReadAloud } from "./TeacherReadAloud";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root | undefined;

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  vi.unstubAllGlobals();
  window.getSelection()?.removeAllRanges();
  document.body.replaceChildren();
});

function click(label: string) {
  const button = Array.from(document.querySelectorAll("dialog button")).find(b => b.textContent === label);
  expect(button).toBeTruthy();
  act(() => (button as HTMLButtonElement).click());
}

function mount(localService: boolean, select?: (root: HTMLElement) => void) {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  const voice = { localService, lang: "hr-HR", name: "Ogledni glas", voiceURI: "hr-1" };
  const speech = { getVoices: () => [voice, { ...voice, localService: false, voiceURI: "remote" }], pause: vi.fn(), speak: vi.fn(), resume: vi.fn(), cancel: vi.fn() };
  vi.stubGlobal("speechSynthesis", speech);
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  const current = document.createElement("div");
  current.innerHTML = '<header>Predani rad V1</header><p data-node-id="1">Ogledni odlomak.</p><aside>Bilješke</aside>';
  document.body.appendChild(current);
  select?.(current);
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(createElement(TeacherReadAloud, { manuscript: { current } })));
  const button = host.querySelector("button")!;
  expect(button.getAttribute("aria-label")).toBe("Čitaj naglas");
  act(() => button.click());
  return { button, speech, voice };
}

it("pairs each reading scope with a decorative glyph and arrow without changing its accessible text", () => {
  mount(true, root => window.getSelection()!.selectAllChildren(root.querySelector("p")!));
  const controls = Array.from(document.querySelectorAll("dialog button:not([aria-label])"));
  expect(controls.map(control => control.textContent)).toEqual(["Čitaj odabir", "Čitaj odlomak", "Čitaj cijeli rad"]);
  for (const control of controls) {
    expect(control.querySelectorAll('svg[aria-hidden="true"]:not(:empty)')).toHaveLength(2);
  }
});

it("reads only manuscript nodes locally, stops on request and cancels on leaving the work", () => {
  const { button, speech, voice } = mount(true);
  expect(speech.speak).not.toHaveBeenCalled();
  expect(document.querySelectorAll("select:first-of-type")[0]?.children).toHaveLength(1);
  click("Čitaj cijeli rad");
  expect(speech.speak).toHaveBeenCalledWith(expect.objectContaining({ text: "Ogledni odlomak.", voice }));
  act(() => button.click());
  click("Pauza");
  expect(speech.pause).toHaveBeenCalledOnce();
  speech.resume.mockClear();
  click("Nastavi");
  expect(speech.resume).toHaveBeenCalledOnce();
  speech.cancel.mockClear();
  click("Zaustavi");
  expect(speech.cancel).toHaveBeenCalledOnce();
  act(() => button.click());
  click("Čitaj odlomak");
  speech.cancel.mockClear();
  act(() => root!.unmount());
  root = undefined;
  expect(speech.cancel).toHaveBeenCalledOnce();
});

it("does not hand student text to a remote voice when there is no local Croatian voice", () => {
  const { speech } = mount(false);
  expect(speech.speak).not.toHaveBeenCalled();
  expect(document.querySelector("dialog")?.textContent).toContain("lokalni hrvatski glas");
});

it("clips the selection to manuscript blocks and applies the chosen speed", () => {
  const { speech } = mount(true, root => {
    root.insertAdjacentHTML("beforeend", '<p data-node-id="2">Drugi odlomak.</p>');
    const range = document.createRange();
    range.setStart(root.querySelector("p")!.firstChild!, 8);
    range.setEnd(root.lastChild!.firstChild!, 5);
    window.getSelection()!.addRange(range);
  });
  const speed = document.querySelectorAll("select")[1]!;
  speed.value = "1.15";
  act(() => { speed.dispatchEvent(new Event("change", { bubbles: true })); });
  click("Čitaj odabir");
  expect(speech.speak).toHaveBeenCalledWith(expect.objectContaining({ text: "odlomak.", rate: 1.15 }));
  act(() => { speech.speak.mock.calls[0]![0].onend(); });
  expect(speech.speak).toHaveBeenLastCalledWith(expect.objectContaining({ text: "Drugi", rate: 1.15 }));
  expect(speech.speak).toHaveBeenCalledTimes(2);
});

it("does not offer a selection crossing into the notes", () => {
  mount(true, root => {
    const range = document.createRange();
    range.setStart(root.querySelector("p")!.firstChild!, 0);
    range.setEnd(root.querySelector("aside")!.firstChild!, 3);
    window.getSelection()!.addRange(range);
  });
  expect(document.querySelector("dialog")?.textContent).not.toContain("Čitaj odabir");
});

it.each([
  ["Čitaj odabir", ["redak."]],
  ["Čitaj odlomak", ["Prvi redak."]],
  ["Čitaj cijeli rad", ["Prvi redak.", "Drugi redak."]],
] as const)("reads nested paragraphs once for %s", (action, expected) => {
  const { speech } = mount(true, root => {
    root.innerHTML = '<div data-node-id="a" data-box="note"><p data-node-id="b">Prvi redak.</p><p data-node-id="c">Drugi redak.</p></div>';
    const text = root.querySelector("p")!.firstChild!;
    const range = document.createRange();
    range.setStart(text, 5);
    range.setEnd(text, 11);
    window.getSelection()!.addRange(range);
  });
  click(action);
  for (const [i, line] of expected.entries()) {
    const utterance = speech.speak.mock.calls[i]![0];
    expect(utterance.text).toBe(line);
    act(() => { utterance.onend(); });
  }
  expect(speech.speak).toHaveBeenCalledTimes(expected.length);
});

it("skips paragraphs clipped above a scrolling pane", () => {
  const { speech } = mount(true, root => {
    root.style.overflowY = "auto";
    root.getBoundingClientRect = () => new DOMRect(0, 142, 320, 380);
    root.innerHTML = '<p data-node-id="1">Iznad.</p><p data-node-id="2">Vidljiv.</p>';
    root.querySelectorAll("p").forEach((el, i) => {
      el.getBoundingClientRect = () => new DOMRect(0, i ? 160 : 80, 320, 32);
    });
  });
  click("Čitaj odlomak");
  expect(speech.speak.mock.calls[0]![0].text).toBe("Vidljiv.");
});

it("reads the first visible block with text rather than a blank paragraph", () => {
  const { speech } = mount(true, root => {
    root.style.overflowY = "auto";
    root.getBoundingClientRect = () => new DOMRect(0, 100, 320, 400);
    root.innerHTML = '<p data-node-id="1">Iznad.</p><p data-node-id="2"> <br></p><p data-node-id="3">Vidljiv tekst.</p>';
    root.querySelectorAll("p").forEach((el, i) => {
      el.getBoundingClientRect = () => new DOMRect(0, 40 + i * 75, 320, 32);
    });
  });
  click("Čitaj odlomak");
  expect(speech.speak).toHaveBeenCalledWith(expect.objectContaining({ text: "Vidljiv tekst." }));
});

it("falls back to the first block with text when no manuscript block is visible", () => {
  const { speech } = mount(true, root => {
    root.innerHTML = '<p data-node-id="1">&nbsp;<br></p><p data-node-id="2">Prvi tekst.</p>';
  });
  click("Čitaj odlomak");
  expect(speech.speak).toHaveBeenCalledWith(expect.objectContaining({ text: "Prvi tekst." }));
});
