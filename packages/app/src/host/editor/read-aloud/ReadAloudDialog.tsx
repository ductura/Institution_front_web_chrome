"use client";

// ED-OGL-7: the voice choice of reading aloud, in the sample's dialog layout ("Glas", then a note). The voices are those the
// browser offers (the Croatian ones when it has any); the choice is kept in this browser and used by the next reading.
import { useEffect, useState, useSyncExternalStore } from "react";

import { OglField, OglModal, OglNote } from "@/components/editor/ogl-modal/OglModal";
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
  if (!open) return null;
  return (
    <OglModal title={t.voice.dialogTitle} onClose={onClose}>
      {voices.length === 0 ? (
        <OglNote>{t.voice.noVoices}</OglNote>
      ) : (
        <>
          <OglField name={t.voice.label}>
            <select value={value} onChange={(e) => setVoiceURI(e.currentTarget.value === "" ? null : e.currentTarget.value)}>
              <option value="">{t.voice.standard}</option>
              {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{`${v.name} (${v.lang})`}</option>)}
            </select>
          </OglField>
          <OglNote>{t.voice.note}</OglNote>
        </>
      )}
    </OglModal>
  );
}
