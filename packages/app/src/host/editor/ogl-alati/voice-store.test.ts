// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createElement, act } from "react";
import { createRoot } from "react-dom/client";

import { createReadAloud } from "../read-aloud/controller";
import { ReadAloudDialog } from "../read-aloud/ReadAloudDialog";
import { readAloudHr as t } from "../read-aloud/messages.hr";
import { pickVoice, type SpeechVoice } from "../read-aloud/support";
import { VOICE_KEY, chosenVoice, forgetVoice, getVoiceURI, loadVoice, saveVoice, setVoiceURI, voiceChoices } from "./voice-store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const hr: SpeechVoice = { lang: "hr-HR", name: "Izmišljeni glas", voiceURI: "hr-1" };
const hr2: SpeechVoice = { lang: "hr_HR", name: "Drugi glas", voiceURI: "hr-2" };
const en: SpeechVoice = { lang: "en-GB", name: "Another voice", voiceURI: "en-1" };

beforeEach(() => { localStorage.clear(); forgetVoice(); });
afterEach(() => { document.body.innerHTML = ""; localStorage.clear(); forgetVoice(); });

describe("voice store (ED-OGL-7)", () => {
  it("offers Croatian voices when there are any, otherwise all of them", () => {
    expect(voiceChoices([en, hr, hr2])).toEqual([hr, hr2]);
    expect(voiceChoices([en])).toEqual([en]);
    expect(voiceChoices([])).toEqual([]);
  });
  it("finds the chosen voice only while it is still offered", () => {
    expect(chosenVoice([hr, en], "en-1")).toBe(en);
    expect(chosenVoice([hr], "en-1")).toBeNull();
    expect(chosenVoice([hr], null)).toBeNull();
  });
  it("keeps the choice in storage and forgets it when cleared", () => {
    saveVoice("hr-2");
    expect(localStorage.getItem(VOICE_KEY)).toBe("hr-2");
    expect(loadVoice()).toBe("hr-2");
    saveVoice(null);
    expect(loadVoice()).toBeNull();
  });
  it("setVoiceURI saves, notifies and is read back", () => {
    setVoiceURI("hr-1");
    expect(getVoiceURI()).toBe("hr-1");
    expect(localStorage.getItem(VOICE_KEY)).toBe("hr-1");
  });
  it("the picker prefers the chosen voice and falls back to the usual pick", () => {
    expect(pickVoice([hr, en], "en-1")).toEqual({ voice: en, fallback: true });
    expect(pickVoice([hr, hr2], "hr-2")).toEqual({ voice: hr2, fallback: false });
    expect(pickVoice([hr, en], "gone")).toEqual({ voice: hr, fallback: false });
  });
});

describe("the chosen voice reaches the utterance", () => {
  it("speaks with the chosen voice", () => {
    const spoken: { voice: SpeechVoice | null }[] = [];
    class Utterance { lang = ""; rate = 1; voice: SpeechVoice | null = null; onstart = null; onend = null; onerror = null; constructor(public text: string) {} }
    const host = {
      SpeechSynthesisUtterance: Utterance as never,
      speechSynthesis: { speak: (u: never) => void spoken.push(u), cancel: () => undefined, pause: () => undefined, resume: () => undefined, getVoices: () => [hr, hr2] },
    };
    const reader = createReadAloud({}, host, undefined, () => "hr-2");
    reader.start("Izmišljena rečenica.");
    expect(spoken[0]?.voice).toBe(hr2);
  });
});

describe("read-aloud dialog voice choice", () => {
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
  });
  const mount = (voices: SpeechVoice[]) => {
    const host = document.body.appendChild(document.createElement("div"));
    const speechSynthesis = { getVoices: () => voices, speak() {}, cancel() {}, pause() {}, resume() {} };
    act(() => { createRoot(host).render(createElement(ReadAloudDialog, { open: true, onClose: () => undefined, host: { speechSynthesis } })); });
    return host;
  };
  it("lists the voices and stores the choice", () => {
    mount([en, hr, hr2]);
    const select = document.querySelector("select") as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(["", "hr-1", "hr-2"]);
    act(() => { select.value = "hr-2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(getVoiceURI()).toBe("hr-2");
  });
  it("says so when the browser has no voices, without a dead select", () => {
    mount([]);
    expect(document.querySelector("select")).toBeNull();
    expect(document.body.textContent).toContain(t.voice.noVoices);
  });
});
