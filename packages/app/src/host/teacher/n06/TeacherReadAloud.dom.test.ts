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
  document.body.replaceChildren();
});

function mount(localService: boolean) {
  const voice = { localService, lang: "hr-HR", name: "Ogledni glas", voiceURI: "hr-1" };
  const speech = { getVoices: () => [voice], speak: vi.fn(), resume: vi.fn(), cancel: vi.fn() };
  vi.stubGlobal("speechSynthesis", speech);
  vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
  const current = document.createElement("div");
  current.innerHTML = '<header>Predani rad V1</header><p data-node-id="1">Izmišljeni tekst.</p><aside>Bilješke</aside>';
  const host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() => root!.render(createElement(TeacherReadAloud, { manuscript: { current } })));
  const button = host.querySelector("button")!;
  expect(button.getAttribute("aria-label")).toBe("Čitaj naglas");
  act(() => button.click());
  return { button, speech, voice };
}

it("reads only manuscript nodes locally, stops on request and cancels on leaving the work", () => {
  const { button, speech, voice } = mount(true);
  expect(speech.speak).toHaveBeenCalledWith(expect.objectContaining({ text: "Izmišljeni tekst.", voice }));
  expect(button.getAttribute("aria-label")).toBe("Zaustavi čitanje");
  speech.cancel.mockClear();
  act(() => button.click());
  expect(speech.cancel).toHaveBeenCalledOnce();
  act(() => button.click());
  speech.cancel.mockClear();
  act(() => root!.unmount());
  root = undefined;
  expect(speech.cancel).toHaveBeenCalledOnce();
});

it("does not hand student text to a remote voice when there is no local Croatian voice", () => {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  const { speech } = mount(false);
  expect(speech.speak).not.toHaveBeenCalled();
  expect(document.querySelector("dialog")?.textContent).toContain("lokalni hrvatski glas");
});
