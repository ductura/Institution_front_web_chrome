/**
 * DIKTAT-GOVOR-WEB-LOGIKA: one dictation, from the click that starts it to its end. The microphone is on only while
 * `phase` is "listening". `stop` (the student's click) turns it off and still writes what was said; `end` (the page
 * closes, the connection is lost, the session ends, the work takes no more changes) turns it off and drops the rest.
 */

import type { DictationPort } from "@/client/dictation";

import type { Microphone, MicrophoneRefusal, OpenMicrophone } from "./microphone";
import { SpeechPieces } from "./pieces";

export type DictationPhase = "opening" | "listening" | "finishing";

/** Why it ended. `stopped`: the student ended it and all was written; `closed`: nobody is left to tell. */
export type DictationEnd = "stopped" | "closed" | "offline" | "unavailable" | "busy" | "refused" | "lost" | MicrophoneRefusal;

export type DictationDeps = {
  readonly port: Pick<DictationPort, "hear">;
  readonly openMicrophone: OpenMicrophone;
  /** Whether the work takes changes now; asked with every sound, so the microphone never outlives the right to write. */
  readonly canWrite: () => boolean;
  /** Writes one phrase at the cursor: false when it could not, "later" while an input method is composing there. */
  readonly write: (phrase: string) => boolean | "later";
  readonly onPhase: (phase: DictationPhase) => void;
  readonly onEnd: (reason: DictationEnd) => void;
};

export type Dictation = { stop(): void; end(reason: DictationEnd): void };

/** Pieces waiting for the server; past this the recognition does not keep up and going on would only lose more. */
const MOST_WAITING = 6;
const MOST_TRIES = 3;
/** A longer wait than this is the limit of a minute, not a moment without a free place. */
const LONGEST_WAIT_S = 5;
const COMPOSING_CHECK_MS = 100;
const COMPOSING_CHECKS = 20;

export function startDictation(deps: DictationDeps): Dictation {
  const abort = new AbortController();
  const waiting: Int16Array[] = [];
  let microphone: Microphone | null = null;
  let pieces: SpeechPieces | null = null;
  let stopping = false;
  let over = false;
  let sending = false;

  const microphoneOff = () => { microphone?.close(); microphone = null; };
  const end = (reason: DictationEnd) => {
    if (over) return;
    over = true;
    microphoneOff();
    abort.abort();
    waiting.length = 0;
    deps.onEnd(reason);
  };
  const pause = (ms: number) => new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    abort.signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
  });

  /** The text of one piece, or why the dictation ends with it. */
  const hear = async (piece: Int16Array): Promise<{ text: string } | DictationEnd> => {
    for (let tries = 1; ; tries += 1) {
      const heard = await deps.port.hear(piece, abort.signal);
      if (over) return "closed";
      if (heard.kind === "text") return { text: heard.text };
      if (heard.kind !== "busy") return heard.kind;
      if (tries >= MOST_TRIES || heard.seconds > LONGEST_WAIT_S) return "busy";
      await pause(heard.seconds * 1000);
      if (over) return "closed";
    }
  };

  /** One piece at a time, so the phrases stand in the work in the order they were said. */
  const send = async () => {
    if (sending) return;
    sending = true;
    for (let piece = waiting.shift(); piece && !over; piece = waiting.shift()) {
      const heard = await hear(piece);
      if (typeof heard === "string") return end(heard);
      if (heard.text.trim() === "") continue;
      let written: boolean | "later" = "later";
      for (let checks = 0; written === "later" && checks <= COMPOSING_CHECKS; checks += 1) {
        if (checks > 0) await pause(COMPOSING_CHECK_MS);
        if (over) return;
        if (!deps.canWrite()) return end("refused");
        written = deps.write(heard.text);
      }
      if (written !== true) return end("failed");
    }
    sending = false;
    if (stopping) end("stopped");
  };

  const add = (piece: Int16Array) => {
    if (waiting.length >= MOST_WAITING) return end("busy");
    waiting.push(piece);
    void send();
  };

  const onSound = (sound: Float32Array) => {
    if (over || stopping || !pieces) return;
    if (!deps.canWrite()) return end("refused");
    for (const piece of pieces.push(sound)) if (!over) add(piece);
  };

  deps.onPhase("opening");
  void deps.openMicrophone(onSound, () => end("lost")).then((opened) => {
    if (typeof opened === "string") return end(opened);
    // Stopped or left while the browser was still asking for the permission.
    if (over || stopping) { opened.close(); return end("stopped"); }
    microphone = opened;
    pieces = new SpeechPieces(opened.rate);
    deps.onPhase("listening");
  }, () => end("failed"));

  return {
    end,
    stop: () => {
      if (over || stopping) return;
      stopping = true;
      microphoneOff();
      if (!pieces) return end("stopped");
      deps.onPhase("finishing");
      const rest = pieces.rest();
      if (rest) waiting.push(rest);
      void send();
    },
  };
}
