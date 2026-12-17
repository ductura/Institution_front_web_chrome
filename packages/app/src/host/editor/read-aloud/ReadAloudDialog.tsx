"use client";

// ED-OGL-7: the voice choice of reading aloud, in the sample's dialog layout ("Glas", then a note). The voices are those the
// browser offers (the Croatian ones when it has any); the choice is kept in this browser and used by the next reading.
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button, Dialog, Select } from "@ductura/ui";

import { getVoiceURI, setVoiceURI, subscribeVoice, voiceChoices } from "../ogl-alati/voice-store";
import { readAloudHr as t } from "./messages.hr";
import type { SpeechSynthesisLike, SpeechVoice } from "./support";

type Host = { speechSynthesis?: SpeechSynthesisLike & { addEventListener?: (type: string, fn: () => void) => void; removeEventListener?: (type: string, fn: () => void) => void } };

/** The voices now on offer; voices of some browsers arrive late, so it listens for `voiceschanged`. */
export function useVoices(host: Host = globalThis as Host): SpeechVoice[] {
  const synth = host.speechSynthesis;
  const [voices, setVoices] = useState<SpeechVoice[]>(() => synth?.getVoices() ?? []);
  useEffect(() => {
    if (!synth) return;
    const refresh = () => setVoices(synth.getVoices());
    refresh();
    synth.addEventListener?.("voiceschanged", refresh);
    return () => synth.removeEventListener?.("voiceschanged", refresh);
  }, [synth]);
  return voices;
}

export function ReadAloudDialog({ open, onClose, host }: { open: boolean; onClose: () => void; host?: Host }) {
  const voices = voiceChoices(useVoices(host));
  const chosen = useSyncExternalStore(subscribeVoice, getVoiceURI, () => null);
  const value = voices.some((v) => v.voiceURI === chosen) ? (chosen as string) : "";
  return (
    <Dialog open={open} title={t.voice.menu} onClose={onClose} actions={<Button onClick={onClose}>{t.voice.done}</Button>}>
      {voices.length === 0 ? (
        <p role="status">{t.voice.noVoices}</p>
      ) : (
        <>
          <Select label={t.voice.label} value={value}
            options={[{ value: "", label: t.voice.standard }, ...voices.map((v) => ({ value: v.voiceURI, label: `${v.name} (${v.lang})` }))]}
            onChange={(e) => setVoiceURI(e.currentTarget.value === "" ? null : e.currentTarget.value)} />
          <p>{t.voice.note}</p>
        </>
      )}
    </Dialog>
  );
}
