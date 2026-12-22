/** Reading aloud with the browser's speech synthesis. There is no speech recognition in the browser here. */
type SpeechHost = {
  speechSynthesis?: { speak(utterance: unknown): void; cancel(): void };
  SpeechSynthesisUtterance?: new (text: string) => { lang: string; onend: (() => void) | null; onerror: (() => void) | null };
};

export const speechSupport = (host: SpeechHost = globalThis as SpeechHost) => ({
  reading: !!(host.speechSynthesis && host.SpeechSynthesisUtterance),
});

const LANG = "hr-HR";
/** Reads text aloud in Croatian, replacing anything already being read. Returns false when there is nothing to read. */
export function readAloud(text: string, onEnd: () => void, host: SpeechHost = globalThis as SpeechHost): boolean {
  const synth = host.speechSynthesis;
  const Utterance = host.SpeechSynthesisUtterance;
  if (!synth || !Utterance || !text.trim()) return false;
  synth.cancel();
  const utterance = new Utterance(text);
  utterance.lang = LANG;
  utterance.onend = onEnd;
  utterance.onerror = onEnd;
  synth.speak(utterance);
  return true;
}

export const stopReading = (host: SpeechHost = globalThis as SpeechHost) => host.speechSynthesis?.cancel();
