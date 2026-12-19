// ED-OGL-7: the voice chosen for reading aloud ("Glas" in the read-aloud dialog). Only the voice's id is kept, in this browser.
// An id the browser no longer offers is ignored and the usual pick (a Croatian voice, else the default) is used.
import type { SpeechVoice } from "../read-aloud/support";

export const VOICE_KEY = "ductura.editor.read-voice.v1";

const isCroatian = (voice: SpeechVoice) => /^hr([-_]|$)/i.test(voice.lang);

/** What the select offers: the Croatian voices when the browser has any, otherwise every voice (so the choice is never empty). */
export function voiceChoices(voices: readonly SpeechVoice[]): SpeechVoice[] {
  const croatian = voices.filter(isCroatian);
  return croatian.length > 0 ? croatian : [...voices];
}

/** The chosen voice if it is still offered. */
export function chosenVoice(voices: readonly SpeechVoice[], voiceURI: string | null): SpeechVoice | null {
  if (!voiceURI) return null;
  return voices.find((v) => v.voiceURI === voiceURI) ?? null;
}

export function loadVoice(storage: Pick<Storage, "getItem"> | null = safeStorage()): string | null {
  try {
    const v = storage?.getItem(VOICE_KEY);
    return typeof v === "string" && v !== "" ? v : null;
  } catch {
    return null;
  }
}

export function saveVoice(voiceURI: string | null, storage: Pick<Storage, "setItem" | "removeItem"> | null = safeStorage()): void {
  try {
    if (voiceURI) storage?.setItem(VOICE_KEY, voiceURI);
    else storage?.removeItem(VOICE_KEY);
  } catch {
    // Blocked storage: the choice holds for this visit only.
  }
}

let current: { value: string | null } | null = null;
const listeners = new Set<() => void>();

export function getVoiceURI(): string | null {
  return (current ??= { value: loadVoice() }).value;
}

export function setVoiceURI(voiceURI: string | null): void {
  current = { value: voiceURI };
  saveVoice(voiceURI);
  for (const listener of [...listeners]) listener();
}

export function subscribeVoice(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Test seam: forget the remembered choice so the next read goes to storage again. */
export function forgetVoice(): void {
  current = null;
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
