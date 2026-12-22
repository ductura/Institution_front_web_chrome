/** DIKTAT-GOVOR-WEB-LOGIKA: the microphone. Its sound goes to `onSound` and nowhere else; nothing is recorded to a file. */

export type Microphone = {
  /** Samples a second of what `onSound` gets. */
  readonly rate: number;
  /** Turns the microphone off at once; no sound comes after it. */
  close(): void;
};

/** Why the microphone did not open: the person or the browser refused it, there is none, or something else. */
export type MicrophoneRefusal = "denied" | "noMicrophone" | "failed";

/** `onLost`: the microphone went away by itself (unplugged, its permission withdrawn). */
export type OpenMicrophone = (onSound: (sound: Float32Array) => void, onLost: () => void) => Promise<Microphone | MicrophoneRefusal>;

/** About 85 ms at 48 kHz. */
const BUFFER = 4096;

/** Whether this browser can take sound here at all (a page without HTTPS cannot). */
export const microphoneSupported = (): boolean =>
  typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function" && typeof AudioContext === "function";

function refusalOf(error: unknown): MicrophoneRefusal {
  const name = error instanceof Error || error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  return name === "NotFoundError" ? "noMicrophone" : "failed";
}

export const openMicrophone: OpenMicrophone = async (onSound, onLost) => {
  let stream: MediaStream | null = null;
  let context: AudioContext | null = null;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    stream?.getTracks().forEach((track) => track.stop());
    void context?.close().catch(() => undefined);
  };
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    context = new AudioContext();
    // Not an AudioWorklet: that one loads its code from an address of its own, which the page's CSP and
    // no-direct-api.test.ts would each need an exception for. The work here is a copy and a sum.
    const tap = context.createScriptProcessor(BUFFER, 1, 1);
    tap.onaudioprocess = (event) => { if (!closed) onSound(event.inputBuffer.getChannelData(0)); };
    context.createMediaStreamSource(stream).connect(tap);
    // The browser runs the node only while it leads somewhere; what it puts out is silence.
    tap.connect(context.destination);
    stream.getAudioTracks().forEach((track) => track.addEventListener("ended", () => { if (!closed) onLost(); }));
    if (context.state === "suspended") await context.resume();
    return { rate: context.sampleRate, close };
  } catch (error) {
    close();
    return refusalOf(error);
  }
};
