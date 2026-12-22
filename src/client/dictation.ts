/**
 * DIKTAT-GOVOR-WEB-LOGIKA: one short piece of the student's speech to our own server and its Croatian text back
 * (`work.dictation.post`, Institution_server docs/contracts/dictation-v1.md). The server keeps neither the sound nor
 * the text and writes nothing into the work; this file keeps neither as well.
 */

import { browserTransport, createApi, type ApiOptions } from "./api";

/** The one form of sound the contract takes: 16-bit PCM, one channel, 16 kHz, with the plain 44-byte WAV header. */
export const DICTATION_RATE = 16_000;
/** The contract's bounds of one piece, 100 ms to 30 s, in samples. */
export const DICTATION_MIN_SAMPLES = DICTATION_RATE / 10;
export const DICTATION_MAX_SAMPLES = DICTATION_RATE * 30;
const HEADER_BYTES = 44;

/**
 * What came back for one piece. `text` is empty when nothing was heard. `busy`: the server asks for a wait (429, or a
 * 503 with Retry-After: all its places are taken). `unavailable`: dictation is off or the recognition does not run.
 * `refused`: this work takes nothing from this person now (404, 409) or the session has ended (401).
 */
export type Heard =
  | { readonly kind: "text"; readonly text: string }
  | { readonly kind: "busy"; readonly seconds: number }
  | { readonly kind: "unavailable" | "refused" | "failed" };

/** Whether the server offers dictation for this work; `unknown` when it could not be asked (no network). */
export type Offered = "yes" | "no" | "unknown";

export interface DictationPort {
  offered(): Promise<Offered>;
  hear(samples: Int16Array, signal: AbortSignal): Promise<Heard>;
}

/** The samples as the contract's WAV file. */
export function wavOf(samples: Int16Array): Uint8Array {
  const bytes = new Uint8Array(HEADER_BYTES + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const tag = (at: number, text: string) => { for (let i = 0; i < text.length; i += 1) bytes[at + i] = text.charCodeAt(i); };
  tag(0, "RIFF");
  view.setUint32(4, bytes.length - 8, true);
  tag(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, DICTATION_RATE, true);
  view.setUint32(28, DICTATION_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => view.setInt16(HEADER_BYTES + i * 2, sample, true));
  return bytes;
}

function base64Of(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/**
 * The question "is it on, and may I write here": a body of the contract's shape that is no sound at all (zero bytes,
 * no WAV header). The server answers 503 while dictation is off and 404 or 409 for a work the person may not write in,
 * before it reads the body; otherwise 422, before the recognition, so asking never takes a place from a speaker.
 */
const QUESTION = "A".repeat(4328);

/** The wait a refusal asks for, or null when it names none. */
const waitOf = (answer: Response): number | null => {
  const seconds = Number(answer.headers.get("retry-after") ?? "");
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
};

export function createDictationPort(documentId: string, options: ApiOptions = {}): DictationPort {
  const send = async (audioBase64: string, signal?: AbortSignal) => {
    let wait: number | null = null;
    const outer = options.fetchImpl ?? browserTransport;
    const call = createApi({
      ...options,
      fetchImpl: async (input, init) => {
        const answer = await outer(input, signal ? { ...init, signal } : init);
        wait = waitOf(answer);
        return answer;
      },
    });
    const result = await call("work.dictation.post", { params: { documentId }, query: undefined, body: { audioBase64 } })
      .catch(() => null);
    return { result, wait: wait as number | null };
  };
  return {
    async offered() {
      const { result } = await send(QUESTION);
      if (result === null) return "unknown";
      if (result.ok || result.code === "invalid_input" || result.code === "too_many_attempts") return "yes";
      return "no";
    },
    async hear(samples, signal) {
      if (samples.length < DICTATION_MIN_SAMPLES || samples.length > DICTATION_MAX_SAMPLES) return { kind: "failed" };
      const { result, wait } = await send(base64Of(wavOf(samples)), signal);
      if (result === null) return { kind: "failed" };
      if (result.ok) return { kind: "text", text: result.body.text };
      if ((result.status === 429 || result.status === 503) && wait !== null) return { kind: "busy", seconds: wait };
      if (result.status === 503) return { kind: "unavailable" };
      if (result.status === 401 || result.status === 404 || result.status === 409) return { kind: "refused" };
      return { kind: "failed" };
    },
  };
}
