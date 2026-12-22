/**
 * DIKTAT-GOVOR-WEB-LOGIKA: the sound of the microphone cut into the pieces the server takes. A piece ends at a pause
 * of the speaker, so no word is cut; speech without a pause is cut at its quietest place. Silence is never sent.
 * Pure: no microphone, no clock, no network.
 */

import { DICTATION_MIN_SAMPLES, DICTATION_RATE } from "@/client/dictation";

/** One frame is 20 ms. */
const FRAME = DICTATION_RATE / 50;
/** What is kept of the silence before the first word (300 ms), so its beginning is not lost. */
const BEFORE = 15;
/** The pause that ends a piece (700 ms). */
const PAUSE = 35;
/** Shorter pieces wait for more (2,2 s): the server takes 30 a minute from one person. */
export const SHORTEST_FRAMES = 110;
/** The longest piece (15 s), and how far back from its end the quietest place is looked for (3 s). */
export const LONGEST_FRAMES = 750;
const LOOK_BACK = 150;
/** Less speech than this (60 ms) is a click of a key or a knock, not a word. */
const LEAST_SPEECH = 3;

/** Loudness (0 to 1): the room's own is followed between these two; speech is well above it. */
const QUIET_ROOM = 0.0025;
const LOUD_ROOM = 0.02;
const ABOVE_ROOM = 2.5;

type Frame = { readonly samples: Int16Array; readonly level: number; readonly speech: boolean };

const joined = (parts: readonly Frame[]): Int16Array => {
  const out = new Int16Array(Math.max(parts.length * FRAME, DICTATION_MIN_SAMPLES));
  parts.forEach((frame, i) => out.set(frame.samples, i * FRAME));
  return out;
};

export class SpeechPieces {
  private held: Frame[] = [];
  private speech = 0;
  private quiet = 0;
  private room = QUIET_ROOM;
  /** Averaging down to 16 kHz: the input samples of the output sample being made. */
  private sum = 0;
  private count = 0;
  private phase = 0;
  private filling = new Int16Array(FRAME);
  private filled = 0;

  /** `rate`: samples a second of what `push` is given. */
  constructor(private readonly rate: number) {}

  /** Takes the next sound; returns the pieces it completed. */
  push(sound: Float32Array): Int16Array[] {
    const out: Int16Array[] = [];
    for (const sample of sound) {
      this.sum += sample;
      this.count += 1;
      this.phase += DICTATION_RATE;
      if (this.phase < this.rate) continue;
      const value = Math.max(-1, Math.min(1, this.sum / this.count));
      this.sum = 0;
      this.count = 0;
      for (; this.phase >= this.rate; this.phase -= this.rate) {
        this.filling[this.filled] = Math.round(value * 32_767);
        this.filled += 1;
        if (this.filled < FRAME) continue;
        const piece = this.frame(this.filling);
        if (piece) out.push(piece);
        this.filling = new Int16Array(FRAME);
        this.filled = 0;
      }
    }
    return out;
  }

  /** What was said since the last piece, or null when nothing was. */
  rest(): Int16Array | null {
    const piece = this.speech >= LEAST_SPEECH ? joined(this.held) : null;
    this.keep([]);
    return piece;
  }

  private frame(samples: Int16Array): Int16Array | null {
    const level = Math.sqrt(samples.reduce((total, s) => total + s * s, 0) / FRAME) / 32_768;
    this.room = Math.min(LOUD_ROOM, Math.max(QUIET_ROOM, Math.min(level, this.room * 1.005)));
    const speech = level > this.room * ABOVE_ROOM;
    this.held.push({ samples, level, speech });
    this.speech += speech ? 1 : 0;
    this.quiet = speech ? 0 : this.quiet + 1;
    if (this.speech === 0 || (this.speech < LEAST_SPEECH && this.quiet >= PAUSE)) {
      this.keep(this.held.slice(-BEFORE), true);
      return null;
    }
    if (this.quiet >= PAUSE && this.held.length >= SHORTEST_FRAMES) {
      const piece = joined(this.held);
      this.keep([]);
      return piece;
    }
    if (this.held.length < LONGEST_FRAMES) return null;
    let cut = this.held.length - LOOK_BACK;
    for (let i = cut; i < this.held.length; i += 1) if (this.held[i]!.level < this.held[cut]!.level) cut = i;
    const piece = joined(this.held.slice(0, cut + 1));
    this.keep(this.held.slice(cut + 1));
    return piece;
  }

  /** Goes on with `parts`; `silence`: what they hold is no speech. */
  private keep(parts: Frame[], silence = false): void {
    this.held = silence ? parts.map((frame) => ({ ...frame, speech: false })) : parts;
    this.speech = this.held.filter((frame) => frame.speech).length;
    const last = this.held.findLastIndex((frame) => frame.speech);
    this.quiet = this.held.length - 1 - last;
  }
}
