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

const hr: SpeechVoice = { lang: "hr-HR", name: "Ogledni glas", voiceURI: "hr-1", localService: true };
const hr2: SpeechVoice = { lang: "hr_HR", name: "Drugi glas", voiceURI: "hr-2", localService: true };
const en: SpeechVoice = { lang: "en-GB", name: "Another voice", voiceURI: "en-1", localService: true };
const net: SpeechVoice = { lang: "hr-HR", name: "Mrežni glas", voiceURI: "net-1", localService: false };

beforeEach(() => { localStorage.clear(); forgetVoice(); });
afterEach(() => { document.body.innerHTML = ""; localStorage.clear(); forgetVoice(); });

describe("voice store (ED-OGL-7)", () => {
  it("offers only the device's Croatian voices", () => {
    expect(voiceChoices([en, net, hr, hr2])).toEqual([hr, hr2]);
    expect(voiceChoices([en, net])).toEqual([]);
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
    expect(pickVoice([hr, hr2], "hr-2")).toBe(hr2);
    expect(pickVoice([hr, en], "en-1")).toBe(hr);
    expect(pickVoice([hr, en], "gone")).toBe(hr);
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
    reader.start("Ogledna rečenica.");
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
    mount([en, net, hr, hr2]);
    const select = document.querySelector("select") as HTMLSelectElement;
    expect([...select.options].map((o) => o.value)).toEqual(["", "hr-1", "hr-2"]);
    act(() => { select.value = "hr-2"; select.dispatchEvent(new Event("change", { bubbles: true })); });
    expect(getVoiceURI()).toBe("hr-2");
  });
  it.each([["no voices", [] as SpeechVoice[]], ["only a network voice", [net, en]]])("says a local voice is needed with %s, without a dead select", (_name, voices) => {
    mount(voices);
    expect(document.querySelector("select")).toBeNull();
    expect(document.body.textContent).toContain(t.status.noVoice);
  });
});
