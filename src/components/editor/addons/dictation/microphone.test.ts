import { afterEach, describe, expect, it, vi } from "vitest";

import { microphoneSupported, openMicrophone, type Microphone } from "./microphone";

afterEach(() => { vi.unstubAllGlobals(); });

/** A browser with one microphone; every part says when it is turned off. */
function browser(options: { refuse?: string; brokenAudio?: boolean } = {}) {
  let ended = () => {};
  const track = { stop: vi.fn(), addEventListener: (_type: string, run: () => void) => { ended = run; } };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  const getUserMedia = vi.fn(async (_wanted: MediaStreamConstraints) => {
    if (options.refuse) throw new DOMException("no", options.refuse);
    return stream;
  });
  const tap = { connect: vi.fn(), onaudioprocess: null as null | ((event: unknown) => void) };
  const close = vi.fn(async () => undefined);
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  vi.stubGlobal("AudioContext", class {
    sampleRate = 44_100; state = "running"; destination = {}; close = close;
    constructor() { if (options.brokenAudio) throw new Error("no audio"); }
    createScriptProcessor() { return tap; }
    createMediaStreamSource() { return { connect: () => tap }; }
  });
  const play = (value: number) => tap.onaudioprocess?.({ inputBuffer: { getChannelData: () => new Float32Array([value]) } });
  return { track, getUserMedia, close, play, unplug: () => ended() };
}

describe("the microphone", () => {
  it("gives its sound while it is on, and nothing after it is turned off", async () => {
    const b = browser();
    const heard: number[] = [];
    const lost = vi.fn();
    const microphone = await openMicrophone((sound) => heard.push(...sound), lost) as Microphone;
    expect(b.getUserMedia.mock.calls[0]![0]).not.toHaveProperty("video");
    expect(microphone.rate).toBe(44_100);
    b.play(1);
    expect(b.track.stop).not.toHaveBeenCalled();
    microphone.close();
    microphone.close();
    b.play(2);
    b.unplug();
    expect(heard).toEqual([1]);
    expect(b.track.stop).toHaveBeenCalledTimes(1);
    expect(b.close).toHaveBeenCalledTimes(1);
    expect(lost).not.toHaveBeenCalled();
  });

  it("says when it goes away by itself", async () => {
    const b = browser();
    const lost = vi.fn();
    await openMicrophone(() => undefined, lost);
    b.unplug();
    expect(lost).toHaveBeenCalledTimes(1);
  });

  it("says why it did not open", async () => {
    for (const [name, why] of [["NotAllowedError", "denied"], ["NotFoundError", "noMicrophone"], ["NotReadableError", "failed"]] as const) {
      browser({ refuse: name });
      expect(await openMicrophone(() => undefined, () => undefined)).toBe(why);
    }
  });

  it("does not leave the microphone on when the sound cannot be read", async () => {
    const b = browser({ brokenAudio: true });
    expect(await openMicrophone(() => undefined, () => undefined)).toBe("failed");
    expect(b.track.stop).toHaveBeenCalledTimes(1);
  });

  it("is not there in a browser without it", () => {
    browser();
    expect(microphoneSupported()).toBe(true);
    vi.stubGlobal("navigator", {});
    expect(microphoneSupported()).toBe(false);
  });
});
