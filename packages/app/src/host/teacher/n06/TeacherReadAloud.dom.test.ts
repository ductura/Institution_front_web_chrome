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
