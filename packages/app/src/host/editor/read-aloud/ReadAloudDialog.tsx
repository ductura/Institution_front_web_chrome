"use client";

// ED-OGL-7: the voice choice of reading aloud, in the sample's dialog layout ("Glas", then a note). The voices are the
// device's own Croatian ones (never a network voice); the choice is kept in this browser and used by the next reading.
import { useEffect, useState, useSyncExternalStore } from "react";

import { OglButton, OglEntry, OglField, OglModal, OglNote, oglStyles } from "@/components/editor/ogl-modal/OglModal";
import { useDialogRequest } from "@/components/editor/commands/dialog-request";
import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { getVoiceURI, setVoiceURI, subscribeVoice, voiceChoices } from "../ogl-alati/voice-store";
import { readingSettingsHr } from "../reading-settings/messages.hr";
import { READ_ALOUD_RATE_STEPS, isRateStep, readAloudRate, setReadAloudRate, subscribeReadAloudRate } from "../reading-settings/rate-store";
import { readingOf, useEditorReading } from "./ReadAloudHost";
import type { ReadScope } from "./highlight";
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

const RATE_LABELS: Record<(typeof READ_ALOUD_RATE_STEPS)[number], string> = {
  0.75: readingSettingsHr.rate.slow, 1: readingSettingsHr.rate.standard, 1.25: readingSettingsHr.rate.fast, 1.5: readingSettingsHr.rate.faster,
};

/**
 * ED-OGL-7: the sample's "Čitanje naglas" (tools.js:380): while a reading is on, soft "Pauza"/"Nastavi" and "Zaustavi"; then the
 * selects "Glas" and "Brzina" and the entries "Čitaj odabir" (only with a selection), "Čitaj odlomak" and "Čitaj cijeli rad".
 * The entries run our reading (`readingOf(editor).read(scope)`), the speed is our rate store.
 */
export function ReadAloudDialog({ open, onClose, host, editor = null }: { open: boolean; onClose: () => void; host?: Host; editor?: Parameters<typeof readingOf>[0] | null }) {
  const voices = voiceChoices(useVoices(host));
  const chosen = useSyncExternalStore(subscribeVoice, getVoiceURI, () => null);
  const rate = useSyncExternalStore(subscribeReadAloudRate, readAloudRate, readAloudRate);
  const snap = useEditorReading(editor);
  const value = voices.some((v) => v.voiceURI === chosen) ? (chosen as string) : "";
  if (!open) return null;
  const ed = editor && !editor.isDestroyed ? editor : null;
  const usable = ed !== null;
  const hasSelection = ed !== null && (ed.state as unknown as { selection?: { empty: boolean } }).selection?.empty === false;
  const start = (scope: ReadScope) => { if (ed) { onClose(); readingOf(ed).read(scope); } };
  const on = snap.state === "reading" || snap.state === "paused";
  return (
    <OglModal title={t.voice.dialogTitle} onClose={onClose}>
      {voices.length === 0 ? (
        <OglNote>{t.status.noVoice}</OglNote>
      ) : (
        <>
          {ed && on ? (
            <div className={`${oglStyles.flex}`}>
              <OglButton kind="soft" icon={snap.state === "paused" ? "Play" : "Pause"}
                onClick={() => (snap.state === "paused" ? readingOf(ed).resume() : readingOf(ed).pause())}>{snap.state === "paused" ? t.resume : t.pause}</OglButton>
              <OglButton kind="soft" icon="Square" onClick={() => readingOf(ed).stop()}>{t.voice.stopShort}</OglButton>
            </div>
          ) : null}
          <OglField name={t.voice.label}>
            <select value={value} onChange={(e) => setVoiceURI(e.currentTarget.value === "" ? null : e.currentTarget.value)}>
              <option value="">{t.voice.standard}</option>
              {voices.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{`${v.name} (${v.lang})`}</option>)}
            </select>
          </OglField>
          <OglField name={t.voice.speed}>
            <select value={String(rate)} onChange={(e) => { const n = Number(e.currentTarget.value); if (isRateStep(n)) setReadAloudRate(n); }}>
              {READ_ALOUD_RATE_STEPS.map((step) => <option key={step} value={String(step)}>{RATE_LABELS[step]}</option>)}
            </select>
          </OglField>
          {hasSelection ? <OglEntry icon="TextSelect" title={t.selection} onClick={() => start("selection")} /> : null}
          <OglEntry icon="Pilcrow" title={t.paragraph} disabled={!usable} onClick={() => start("paragraph")} />
          <OglEntry icon="FileText" title={t.voice.whole} disabled={!usable} onClick={() => start("work")} />
          <OglNote>{t.voice.note}</OglNote>
        </>
      )}
    </OglModal>
  );
}

/** Opens the window for "Čitaj naglas" of Svi alati; mounted on the work page beside ReadAloudHost. */
export function ReadAloudDialogHost() {
  const editor = useLocalEditor();
  const [open, setOpen] = useState(false);
  useDialogRequest("readAloud", () => setOpen(true), editor !== null);
  return <ReadAloudDialog open={open} onClose={() => setOpen(false)} editor={editor as never} />;
}
