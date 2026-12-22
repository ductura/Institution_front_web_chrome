import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DICTATION_RATE, type Heard } from "@/client/dictation";

import type { MicrophoneRefusal } from "./microphone";
import { startDictation, type DictationDeps, type DictationEnd, type DictationPhase } from "./session";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const sound = (seconds: number, loudness: number) =>
  Float32Array.from({ length: DICTATION_RATE * seconds }, (_, i) => loudness * Math.sin((2 * Math.PI * 220 * i) / DICTATION_RATE));
const text = (value: string): Heard => ({ kind: "text", text: value });

function setup(answers: (Heard | Promise<Heard>)[] = [], over: Partial<DictationDeps> = {}, opening?: Promise<MicrophoneRefusal | null>) {
  const phases: DictationPhase[] = [];
  const ends: DictationEnd[] = [];
  const written: string[] = [];
  const close = vi.fn();
  const sent: { samples: number; signal: AbortSignal }[] = [];
  let hearSound: (sound: Float32Array) => void = () => undefined;
  let lose = () => {};
  const dictation = startDictation({
    port: { hear: async (samples, signal) => { sent.push({ samples: samples.length, signal }); return (await answers.shift()) ?? text(""); } },
    openMicrophone: async (onSound, onLost) => {
      const refused = await opening;
      if (refused) return refused;
      hearSound = onSound;
      lose = onLost;
      return { rate: DICTATION_RATE, close };
    },
    canWrite: () => true,
    write: (phrase) => { written.push(phrase); return true; },
    onPhase: (phase) => phases.push(phase),
    onEnd: (reason) => ends.push(reason),
    ...over,
  });
  const settle = () => vi.advanceTimersByTimeAsync(0);
  /** One sentence and the pause after it. */
  const say = async () => { hearSound(sound(3, 0.2)); hearSound(sound(1, 0)); await settle(); };
  return { dictation, phases, ends, written, close, sent, say, settle, sound: (s: Float32Array) => hearSound(s), lose: () => lose() };
}

describe("a dictation", () => {
  it("writes the sentences in the order they were said, also when the first is slow to come back", async () => {
    let slow: (heard: Heard) => void = () => undefined;
    const s = setup([new Promise<Heard>((resolve) => { slow = resolve; }), text("Druga.")]);
    await s.settle();
    await s.say();
    await s.say();
    expect(s.sent).toHaveLength(1);
    slow(text("Prva."));
    await s.settle();
    expect(s.written).toEqual(["Prva.", "Druga."]);
    expect(s.phases).toEqual(["opening", "listening"]);
    expect(s.close).not.toHaveBeenCalled();
  });

  it("turns the microphone off at the student's click and still writes what was said last", async () => {
    const s = setup([text("Zadnja riječ.")]);
    await s.settle();
    s.sound(sound(1, 0.2));
    s.dictation.stop();
    expect(s.close).toHaveBeenCalledTimes(1);
    s.sound(sound(5, 0.2));
    await s.settle();
    expect(s.sent).toHaveLength(1);
    expect(s.written).toEqual(["Zadnja riječ."]);
    expect(s.phases.at(-1)).toBe("finishing");
    expect(s.ends).toEqual(["stopped"]);
  });

  it("ends at once when nothing was said", async () => {
    const s = setup();
    await s.settle();
    s.dictation.stop();
    await s.settle();
    expect(s.sent).toEqual([]);
    expect(s.ends).toEqual(["stopped"]);
  });

  for (const reason of ["closed", "offline"] as const) {
    it(`turns the microphone off and drops the rest when it is ${reason}`, async () => {
      let late: (heard: Heard) => void = () => undefined;
      const s = setup([new Promise<Heard>((resolve) => { late = resolve; })]);
      await s.settle();
      await s.say();
      s.dictation.end(reason);
      expect(s.close).toHaveBeenCalledTimes(1);
      expect(s.sent[0]!.signal.aborted).toBe(true);
      late(text("Prekasno."));
      await s.say();
      expect(s.written).toEqual([]);
      expect(s.sent).toHaveLength(1);
      expect(s.ends).toEqual([reason]);
    });
  }

  it("turns off a microphone that opens after the page was left or the student gave up", async () => {
    for (const leave of ["end", "stop"] as const) {
      let allow: (refused: null) => void = () => undefined;
      const s = setup([], {}, new Promise((resolve) => { allow = resolve; }));
      if (leave === "end") s.dictation.end("closed"); else s.dictation.stop();
      expect(s.close).not.toHaveBeenCalled();
      allow(null);
      await s.settle();
      expect(s.close, leave).toHaveBeenCalledTimes(1);
      expect(s.phases).not.toContain("listening");
      expect(s.ends).toEqual([leave === "end" ? "closed" : "stopped"]);
    }
  });

  it("turns off with the next sound once the work takes no more changes, and writes nothing into it", async () => {
    let open = true;
    const s = setup([text("Ne smije ući.")], { canWrite: () => open });
    await s.settle();
    open = false;
    s.sound(sound(0.1, 0));
    expect(s.close).toHaveBeenCalledTimes(1);
    expect(s.ends).toEqual(["refused"]);

    open = true;
    const late = setup([text("Ne smije ući.")], { canWrite: () => open });
    await late.settle();
    late.sound(sound(1, 0.2));
    late.dictation.stop();
    open = false;
    await late.settle();
    expect(late.written).toEqual([]);
    expect(late.ends).toEqual(["refused"]);
  });

  it("ends with the reason of the server or the microphone", async () => {
    for (const kind of ["unavailable", "refused", "failed"] as const) {
      const s = setup([{ kind }]);
      await s.settle();
      await s.say();
      expect(s.ends).toEqual([kind]);
      expect(s.close).toHaveBeenCalledTimes(1);
    }
    const denied = setup([], {}, Promise.resolve("denied" as const));
    await denied.settle();
    expect(denied.ends).toEqual(["denied"]);
    const lost = setup();
    await lost.settle();
    lost.lose();
    expect(lost.ends).toEqual(["lost"]);
    expect(lost.close).toHaveBeenCalledTimes(1);
  });

  it("sends a piece again after a short wait, and gives up on a long one or the third", async () => {
    const s = setup([{ kind: "busy", seconds: 2 }, text("Ipak.")]);
    await s.settle();
    await s.say();
    expect(s.written).toEqual([]);
    await vi.advanceTimersByTimeAsync(2000);
    expect(s.written).toEqual(["Ipak."]);
    expect(s.ends).toEqual([]);

    const long = setup([{ kind: "busy", seconds: 40 }]);
    await long.settle();
    await long.say();
    expect(long.ends).toEqual(["busy"]);

    const thrice = setup([{ kind: "busy", seconds: 2 }, { kind: "busy", seconds: 2 }, { kind: "busy", seconds: 2 }]);
    await thrice.settle();
    await thrice.say();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(thrice.sent).toHaveLength(3);
    expect(thrice.ends).toEqual(["busy"]);
  });

  it("stops instead of piling up speech the recognition cannot keep up with", async () => {
    const s = setup([new Promise<Heard>(() => undefined)]);
    await s.settle();
    for (let i = 0; i < 10; i += 1) await s.say();
    expect(s.ends).toEqual(["busy"]);
    expect(s.close).toHaveBeenCalledTimes(1);
  });

  it("waits for an input method that is composing, then writes; a refused write ends it", async () => {
    const answers = ["later", "later", true] as const;
    let at = 0;
    const write = vi.fn(() => answers[at++]!);
    const s = setup([text("Rečenica.")], { write });
    await s.settle();
    await s.say();
    expect(write).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(write).toHaveBeenCalledTimes(3);
    expect(s.ends).toEqual([]);

    const refused = setup([text("Rečenica.")], { write: () => false });
    await refused.settle();
    await refused.say();
    expect(refused.ends).toEqual(["failed"]);
  });
});
