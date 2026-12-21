/** Web Speech API wrappers. Dictation runs only with on-device recognition; there is no fallback to a remote one. */
type Recognition = {
  processLocally: boolean;
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void;
};
type RecognitionClass = (new () => Recognition) & {
  available?: (options: { langs: string[]; processLocally: boolean }) => Promise<string>;
};
type SpeechHost = {
  SpeechRecognition?: RecognitionClass;
  webkitSpeechRecognition?: RecognitionClass;
  speechSynthesis?: { speak(utterance: unknown): void; cancel(): void };
  SpeechSynthesisUtterance?: new (text: string) => { lang: string; onend: (() => void) | null; onerror: (() => void) | null };
};

export const speechSupport = (host: SpeechHost = globalThis as SpeechHost) => ({
  reading: !!(host.speechSynthesis && host.SpeechSynthesisUtterance),
});

const LANG = "hr-HR";
/** Constructors the browser has confirmed to recognise Croatian on the device; only these may be started. */
const onDevice = new WeakSet<RecognitionClass>();

/** True only when the browser supports processLocally and Croatian is available on the device now. Never downloads anything. */
export async function dictationAvailable(host: SpeechHost = globalThis as SpeechHost): Promise<boolean> {
  const Ctor = host.SpeechRecognition ?? host.webkitSpeechRecognition;
  if (!Ctor) return false;
  let ok = false;
  try {
    ok = !!Ctor.prototype && "processLocally" in Ctor.prototype
      && (await Ctor.available?.({ langs: [LANG], processLocally: true })) === "available";
  } catch { /* a refused or broken check means no dictation */ }
  if (ok) onDevice.add(Ctor); else onDevice.delete(Ctor);
  return ok;
}

export type DictationEnd = "ended" | "denied" | "failed";

/** Starts on-device dictation in Croatian; only final phrases reach onText. Returns a stop function, or null
 *  unless dictationAvailable() has confirmed this browser. */
export function startDictation(onText: (phrase: string) => void, onEnd: (reason: DictationEnd) => void, host: SpeechHost = globalThis as SpeechHost): (() => void) | null {
  const Ctor = host.SpeechRecognition ?? host.webkitSpeechRecognition;
  if (!Ctor || !onDevice.has(Ctor)) return null;
  const recognition = new Ctor();
  recognition.processLocally = true;
  recognition.lang = LANG;
  recognition.continuous = true;
  recognition.interimResults = false;
  let reason: DictationEnd = "ended";
  recognition.onresult = (event) => {
    for (let i = event.resultIndex; i < event.results.length; i += 1) {
      const result = event.results[i];
      if (result?.isFinal && result[0].transcript.trim()) onText(result[0].transcript.trim());
    }
  };
  recognition.onerror = (event) => { reason = event.error === "not-allowed" || event.error === "service-not-allowed" ? "denied" : event.error === "aborted" || event.error === "no-speech" ? reason : "failed"; };
  recognition.onend = () => onEnd(reason);
  recognition.start();
  return () => recognition.stop();
}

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
