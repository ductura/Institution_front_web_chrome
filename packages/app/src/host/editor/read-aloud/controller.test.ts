import { describe, expect, it, vi } from "vitest";

import { clampRate, createReadAloud, type ReadAloudState } from "./controller";
import { pickVoice, readAloudSupported, type ReadAloudHost, type SpeechUtteranceLike, type SpeechVoice } from "./support";

// WEB-V20-NAGLAS-JEZGRA: invented text only; fake speechSynthesis.
const localHr: SpeechVoice = { lang: "hr-HR", name: "Ogledni", voiceURI: "lokalni", localService: true };
const networkHr: SpeechVoice = { lang: "hr-HR", name: "Mrežni", voiceURI: "mrezni", localService: false };
const localEn: SpeechVoice = { lang: "en-US", name: "En", voiceURI: "en", localService: true };

function fakeHost(voices: SpeechVoice[] = [localHr]) {
  let paused = false; // like a real synthesiser, cancel() and speak() do not clear it
  const spoken: (SpeechUtteranceLike & { text: string })[] = [];
  const calls: string[] = [];
  class Utterance {
    lang = ""; rate = 1; voice: SpeechVoice | null = null;
    onstart: (() => void) | null = null; onend: (() => void) | null = null; onerror: ((e: { error?: string }) => void) | null = null;
    constructor(public text: string) {}
  }
  const host: ReadAloudHost = {
    SpeechSynthesisUtterance: Utterance as never,
    speechSynthesis: {
      speak: (u) => { calls.push("speak"); spoken.push(u as never); },
      cancel: () => { calls.push("cancel"); },
      pause: () => { calls.push("pause"); paused = true; },
      resume: () => { calls.push("resume"); paused = false; },
      getVoices: () => voices,
    },
  };
  const endCurrent = () => spoken[spoken.length - 1]?.onend?.();
  return { host, spoken, calls, endCurrent, isPaused: () => paused };
}

describe("support", () => {
  it("reports unsupported without synthesiser or utterance class", () => {
    expect(readAloudSupported({})).toBe(false);
    expect(readAloudSupported({ speechSynthesis: fakeHost().host.speechSynthesis })).toBe(false);
    expect(readAloudSupported(fakeHost().host)).toBe(true);
  });
  it("picks only local Croatian voices: hr-HR first, never a network or foreign one", () => {
    const regional = { lang: "hr", name: "x", voiceURI: "x", localService: true };
    expect(pickVoice([localEn, regional, localHr])).toBe(localHr);
    expect(pickVoice([networkHr, regional])).toBe(regional);
    expect(pickVoice([networkHr, localHr], "mrezni")).toBe(localHr); // a stored choice of a network voice is ignored
    expect(pickVoice([networkHr, localEn])).toBeNull();
    expect(pickVoice([{ lang: "hr-HR", name: "?", voiceURI: "?" }])).toBeNull(); // unknown origin is not local
  });
});

describe("createReadAloud", () => {
  it("clamps the rate to 0.75..1.5", () => {
    expect(clampRate(0.1)).toBe(0.75);
    expect(clampRate(9)).toBe(1.5);
    expect(clampRate(1.25)).toBe(1.25);
    expect(clampRate(Number.NaN)).toBe(1);
  });

  it("is unsupported and speaks nothing in an unsupported browser", () => {
    const states: ReadAloudState[] = [];
    const c = createReadAloud({ onStateChange: (s) => states.push(s) }, {});
    expect(c.state).toBe("unsupported");
    expect(c.start("Tekst.")).toBe(false);
    expect(c.state).toBe("unsupported");
    expect(states).toEqual([]);
  });

  it("refuses empty text without touching the synthesiser", () => {
    const f = fakeHost();
    const c = createReadAloud({}, f.host);
    expect(c.start("   ")).toBe(false);
    expect(f.calls).toEqual([]);
    expect(c.state).toBe("idle");
  });

  it("reads chunk by chunk in order with start/end callbacks, hr-HR voice and rate", () => {
    const f = fakeHost([networkHr, localHr]);
    const log: string[] = [];
    const finished = vi.fn();
    const c = createReadAloud({
      onChunkStart: (ch, i) => log.push(`start${i}:${ch.text}`),
      onChunkEnd: (_ch, i) => log.push(`end${i}`),
      onFinish: finished,
    }, f.host, 1.25);
    expect(c.start("Prva. Druga.")).toBe(true);
    expect(c.state).toBe("reading");
    expect(f.spoken).toHaveLength(1);
    expect(f.spoken[0]).toMatchObject({ text: "Prva.", lang: "hr-HR", rate: 1.25, voice: localHr });
    f.spoken[0]?.onstart?.();
    f.endCurrent();
    expect(f.spoken.map((u) => u.text)).toEqual(["Prva.", "Druga."]);
    f.spoken[1]?.onstart?.();
    f.endCurrent();
    expect(log).toEqual(["start0:Prva.", "end0", "start1:Druga.", "end1"]);
    expect(finished).toHaveBeenCalledWith("completed");
    expect(c.state).toBe("idle");
    expect(c.voiceMissing).toBe(false);
  });

  it.each([
    ["only a network Croatian voice", [networkHr]],
    ["only a local foreign voice", [localEn]],
    ["no voice", []],
  ])("speaks nothing with %s", (_name, voices) => {
    const f = fakeHost(voices);
    const c = createReadAloud({}, f.host);
    expect(c.start("Tekst.")).toBe(false);
    expect(c.voiceMissing).toBe(true);
    expect(c.state).toBe("idle");
    expect(f.calls).toEqual([]);
  });

  it("stops instead of using the default voice when the local voice disappears mid-reading", () => {
    const voices = [localHr];
    const f = fakeHost(voices);
    const finished = vi.fn();
    const c = createReadAloud({ onFinish: finished }, f.host);
    c.start("Prva. Druga.");
    voices.splice(0, 1, networkHr);
    f.endCurrent();
    expect(f.spoken).toHaveLength(1);
    expect(finished).toHaveBeenCalledWith("failed");
  });

  it("pauses, resumes and stops", () => {
    const f = fakeHost();
    const finished = vi.fn();
    const c = createReadAloud({ onFinish: finished }, f.host);
    c.start("Prva. Druga.");
    c.pause();
    expect(c.state).toBe("paused");
    c.resume();
    expect(c.state).toBe("reading");
    c.stop();
    expect(c.state).toBe("idle");
    expect(f.calls).toEqual(["cancel", "resume", "speak", "pause", "resume", "cancel", "resume"]);
    expect(finished).toHaveBeenCalledWith("stopped");
    c.pause(); // no-op when idle
    expect(f.calls.at(-1)).toBe("resume");
  });

  it("cancels an older reading when a new one starts; the old callbacks stay silent", () => {
    const f = fakeHost();
    const log: string[] = [];
    const c = createReadAloud({ onChunkEnd: (ch) => log.push(ch.text) }, f.host);
    c.start("Stara prva. Stara druga.");
    const old = f.spoken[0];
    c.start("Nova.");
    expect(f.calls).toEqual(["cancel", "resume", "speak", "cancel", "resume", "speak"]);
    old?.onend?.(); // late event of the cancelled utterance
    expect(f.spoken).toHaveLength(2);
    expect(log).toEqual([]);
    f.endCurrent();
    expect(log).toEqual(["Nova."]);
  });

  it("ends with failed on a synthesis error and ignores errors of a stopped reading", () => {
    const f = fakeHost();
    const finished = vi.fn();
    const c = createReadAloud({ onFinish: finished }, f.host);
    c.start("Prva. Druga.");
    f.spoken[0]?.onerror?.({ error: "synthesis-failed" });
    expect(finished).toHaveBeenLastCalledWith("failed");
    expect(c.state).toBe("idle");
    c.start("Treća.");
    const stale = f.spoken.at(-1);
    c.stop();
    stale?.onerror?.({ error: "canceled" }); // browsers report cancel as an error
    expect(finished).toHaveBeenCalledTimes(2);
    expect(finished).toHaveBeenLastCalledWith("stopped");
  });

  it("applies a new rate from the next chunk", () => {
    const f = fakeHost();
    const c = createReadAloud({}, f.host);
    c.start("Prva. Druga.");
    c.setRate(1.5);
    f.endCurrent();
    expect(f.spoken.map((u) => u.rate)).toEqual([1, 1.5]);
  });

  it("does not stay silent when a new reading starts after a pause", () => {
    const f = fakeHost();
    const c = createReadAloud({}, f.host);
    c.start("Prva.");
    c.pause();
    c.start("Nova."); // replaces a paused reading
    expect(f.isPaused()).toBe(false);
    c.pause();
    c.stop();
    c.start("Opet.");
    expect(f.isPaused()).toBe(false);
  });

  it("keeps index and state consistent when onChunkEnd stops or replaces the reading", () => {
    const f = fakeHost();
    const finished = vi.fn();
    let c: ReturnType<typeof createReadAloud>;
    c = createReadAloud({ onChunkEnd: () => c.stop(), onFinish: finished }, f.host);
    c.start("Prva. Druga.");
    f.endCurrent();
    expect(finished.mock.calls).toEqual([["stopped"]]);
    expect(f.spoken).toHaveLength(1);

    const starts: number[] = [];
    let replaced = false;
    c = createReadAloud({
      onChunkEnd: () => { if (!replaced) { replaced = true; c.start("Nova prva. Nova druga."); } },
      onChunkStart: (_ch, i) => starts.push(i),
    }, f.host);
    c.start("Stara.");
    f.endCurrent();
    f.spoken.at(-1)?.onstart?.();
    expect(f.spoken.at(-1)).toMatchObject({ text: "Nova prva." });
    expect(starts).toEqual([0]);
  });
});
