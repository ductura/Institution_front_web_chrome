/** Read-aloud support check over the Web Speech API. Everything runs in the browser; nothing is sent anywhere. */
export type SpeechVoice = { lang: string; name: string; voiceURI: string; default?: boolean; localService?: boolean };

export type SpeechUtteranceLike = {
  lang: string;
  rate: number;
  voice: SpeechVoice | null;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
};

export type SpeechSynthesisLike = {
  speak(utterance: SpeechUtteranceLike): void;
  cancel(): void;
  pause(): void;
  resume(): void;
  getVoices(): SpeechVoice[];
};

export type ReadAloudHost = {
  speechSynthesis?: SpeechSynthesisLike;
  SpeechSynthesisUtterance?: new (text: string) => SpeechUtteranceLike;
};

export const READ_ALOUD_LANG = "hr-HR";

/** Same test as `speechSupport().reading` of the old addon: both the synthesiser and the utterance class must exist. */
export const readAloudSupported = (host: ReadAloudHost = globalThis as ReadAloudHost): boolean =>
  !!(host.speechSynthesis && host.SpeechSynthesisUtterance);

/**
 * The only voices that may read a student's work: Croatian ones that run on the device (`localService`). A network
 * voice sends the text to its provider, so it is never offered and never used, not even as the browser's default.
 */
export function localCroatianVoices(voices: readonly SpeechVoice[]): SpeechVoice[] {
  return voices.filter((voice) => voice.localService === true && /^hr([-_]|$)/i.test(voice.lang));
}

/** A voice the user chose (`preferredURI`) wins while it is still on offer, then hr-HR, then any local hr. Null: do not speak. */
export function pickVoice(voices: readonly SpeechVoice[], preferredURI: string | null = null): SpeechVoice | null {
  const local = localCroatianVoices(voices);
  return local.find((voice) => voice.voiceURI === preferredURI)
    ?? local.find((voice) => voice.lang.replace("_", "-").toLowerCase() === "hr-hr")
    ?? local[0] ?? null;
}
