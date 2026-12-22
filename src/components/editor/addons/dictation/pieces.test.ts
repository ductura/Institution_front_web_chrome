import { describe, expect, it } from "vitest";

import { DICTATION_MAX_SAMPLES, DICTATION_RATE } from "@/client/dictation";

import { LONGEST_FRAMES, SHORTEST_FRAMES, SpeechPieces } from "./pieces";

/** Sound of `seconds`: a tone of `loudness`, or the faint noise of a quiet room. */
function sound(rate: number, seconds: number, loudness: number): Float32Array {
  return Float32Array.from({ length: Math.round(rate * seconds) }, (_, i) =>
    loudness * Math.sin((2 * Math.PI * 220 * i) / rate) + 0.0005 * Math.sin(i * 12.9898));
}
const TALK = 0.2;
const SILENT = 0;
const FRAME = DICTATION_RATE / 50;
const seconds = (piece: Int16Array) => piece.length / DICTATION_RATE;
/** Feeds the sound in the blocks the browser gives. */
function feed(pieces: SpeechPieces, all: Float32Array): Int16Array[] {
  const out: Int16Array[] = [];
  for (let i = 0; i < all.length; i += 4096) out.push(...pieces.push(all.subarray(i, i + 4096)));
  return out;
}

describe("the pieces of speech", () => {
  it("never makes a piece of silence, however long, nor of a single knock", () => {
    const pieces = new SpeechPieces(48_000);
    expect(feed(pieces, sound(48_000, 40, SILENT))).toEqual([]);
    expect(feed(pieces, sound(48_000, 0.03, TALK))).toEqual([]);
    expect(feed(pieces, sound(48_000, 5, SILENT))).toEqual([]);
    expect(pieces.rest()).toBeNull();
  });

  for (const rate of [48_000, 44_100, 16_000, 8_000]) {
    it(`ends a piece at the pause and keeps its length, from ${rate} Hz`, () => {
      const pieces = new SpeechPieces(rate);
      const out = [...feed(pieces, sound(rate, 1, SILENT)), ...feed(pieces, sound(rate, 3, TALK)), ...feed(pieces, sound(rate, 1, SILENT))];
      expect(out).toHaveLength(1);
      // 0,3 s before the first word, 3 s of speech, 0,7 s of the pause; the rest of the silence is not sent.
      expect(seconds(out[0]!)).toBeGreaterThan(3.8);
      expect(seconds(out[0]!)).toBeLessThan(4.2);
      expect(Math.max(...out[0]!)).toBeGreaterThan(0.18 * 32_767);
      expect(pieces.rest()).toBeNull();
    });
  }

  it("waits with a short word, so one person never sends more than 30 pieces a minute", () => {
    const pieces = new SpeechPieces(DICTATION_RATE);
    const out: Int16Array[] = [];
    for (let i = 0; i < 60; i += 1) out.push(...feed(pieces, sound(DICTATION_RATE, 0.25, TALK)), ...feed(pieces, sound(DICTATION_RATE, 0.75, SILENT)));
    expect(out.length).toBeGreaterThan(5);
    expect(out.length).toBeLessThan(30);
    expect(out.every((piece) => piece.length >= SHORTEST_FRAMES * FRAME)).toBe(true);
  });

  it("cuts speech without a pause at its quietest place and loses none of it", () => {
    const pieces = new SpeechPieces(DICTATION_RATE);
    const said = [sound(DICTATION_RATE, 13, TALK), sound(DICTATION_RATE, 0.1, 0.02), sound(DICTATION_RATE, 7, TALK)];
    const out = said.flatMap((part) => feed(pieces, part));
    expect(out).toHaveLength(1);
    expect(seconds(out[0]!)).toBeGreaterThan(12.9);
    expect(seconds(out[0]!)).toBeLessThan(13.2);
    const rest = pieces.rest()!;
    expect(seconds(out[0]!) + seconds(rest)).toBeCloseTo(20.1, 1);
  });

  it("stays within the contract's 30 s in a room so loud that nobody ever pauses", () => {
    const out = feed(new SpeechPieces(DICTATION_RATE), sound(DICTATION_RATE, 60, 0.3));
    expect(out.length).toBeGreaterThan(3);
    for (const piece of out) expect(piece.length).toBeLessThanOrEqual(Math.min(LONGEST_FRAMES * FRAME, DICTATION_MAX_SAMPLES));
  });

  it("gives what was said last when the student stops, once", () => {
    const pieces = new SpeechPieces(DICTATION_RATE);
    expect(feed(pieces, sound(DICTATION_RATE, 0.5, TALK))).toEqual([]);
    expect(seconds(pieces.rest()!)).toBeCloseTo(0.5, 1);
    expect(pieces.rest()).toBeNull();
  });

  it("keeps a sound louder than full scale within 16 bits", () => {
    const pieces = new SpeechPieces(DICTATION_RATE);
    feed(pieces, new Float32Array(DICTATION_RATE).fill(3));
    expect(new Set(pieces.rest())).toEqual(new Set([32_767]));
  });
});
