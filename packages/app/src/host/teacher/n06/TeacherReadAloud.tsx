"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { OglButton, OglEntry, OglField } from "@/components/editor/ogl-modal/OglModal";
import styles from "./teacher-read-aloud.module.css";
import { textBlocks, visibleParagraph } from "./reading-blocks";
import { ReviewDialog } from "./ReviewDialogs";
import { createReadAloud, type ReadAloudState, type ReadAloudController } from "../../editor/read-aloud/controller";
import { readAloudHr as t } from "../../editor/read-aloud/messages.hr";
import type { ReadAloudHost } from "../../editor/read-aloud/support";
import { readAloudRate } from "../../editor/reading-settings/rate-store";
import { getVoiceURI, setVoiceURI } from "../../editor/ogl-alati/voice-store";

const noVoice = "Za čitanje na ovom uređaju potreban je instaliran lokalni hrvatski glas. Možeš koristiti i čitač zaslona svojeg uređaja.";

/** Pin local voices for the entire reading, including later chunks. Never use a remote default for student work. */
function localVoices() {
  return window.speechSynthesis?.getVoices().filter(v => v.localService && /^hr([-_]|$)/i.test(v.lang)) ?? [];
}

function localHost(voice: SpeechSynthesisVoice): ReadAloudHost {
  const synth = window.speechSynthesis;
  return {
    SpeechSynthesisUtterance: window.SpeechSynthesisUtterance,
    speechSynthesis: {
      getVoices: () => [voice],
      speak: utterance => synth.speak(utterance as SpeechSynthesisUtterance),
      pause: () => synth.pause(), resume: () => synth.resume(), cancel: () => synth.cancel(),
    },
  } as ReadAloudHost;
}

// Capture before the dialog takes focus. Clip each piece to the work, excluding notes between blocks.
function passage(root: HTMLElement | null) {
  const blocks = textBlocks(root);
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  const start = range && blocks.find(block => block.contains(range.startContainer));
  const parts: string[] = [];
  if (range && !range.collapsed && start && blocks.some(block => block.contains(range.endContainer))) {
    for (const block of blocks) {
      if (!range.intersectsNode(block)) continue;
      const piece = document.createRange();
      piece.selectNodeContents(block);
      if (block === start) piece.setStart(range.startContainer, range.startOffset);
      if (block.contains(range.endContainer)) piece.setEnd(range.endContainer, range.endOffset);
      parts.push(piece.toString());
    }
  }
  const selectionText = parts.join("\n").trim();
  const selectedParagraph = start?.textContent?.trim();
  if (selectedParagraph) return { selection: selectionText, paragraph: selectedParagraph };
  const readable = blocks.filter(block => block.textContent?.trim());
  const current = visibleParagraph(root, readable) ?? readable[0];
  return { selection: selectionText, paragraph: current?.textContent?.trim() ?? "" };
}

export function TeacherReadAloud({ manuscript, className }: { manuscript: RefObject<HTMLElement | null>; className?: string }) {
  const reader = useRef<ReadAloudController | null>(null);
  const [state, setState] = useState<ReadAloudState>("idle");
  const active = state === "reading" || state === "paused";
  const [picked, setPicked] = useState<ReturnType<typeof passage> | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [uri, setUri] = useState<string | null>(null);
  const [rate, setRate] = useState(() => readAloudRate());
  const snapshot = useRef<ReturnType<typeof passage> | null>(null);
  useEffect(() => {
    if (!picked) return;
    const refresh = () => setVoices(localVoices());
    window.speechSynthesis?.addEventListener?.("voiceschanged", refresh);
    return () => window.speechSynthesis?.removeEventListener?.("voiceschanged", refresh);
  }, [picked]);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    window.speechSynthesis?.getVoices();
    const stop = () => reader.current?.stop();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("dialog[open]")) stop();
    };
    document.addEventListener("keydown", key);
    window.addEventListener("pagehide", stop);
    return () => {
      document.removeEventListener("keydown", key);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, []);
  const open = () => {
    setPicked(snapshot.current ?? passage(manuscript.current));
    snapshot.current = null;
    setVoices(localVoices());
    setUri(getVoiceURI());
    setNotice("");
  };
  const selected = voices.find(v => v.voiceURI === uri) ?? voices[0];
  const start = (text: string) => {
    if (!text) return setNotice(t.status.noText);
    const voice = localVoices().find(v => v.voiceURI === selected?.voiceURI);
    if (!voice || !window.SpeechSynthesisUtterance) return setNotice(noVoice);
    reader.current?.stop();
    setVoiceURI(voice.voiceURI);
    reader.current = createReadAloud({
      onStateChange: setState,
      onFinish: reason => { if (reason === "failed") setNotice(t.status.failed); },
    }, localHost(voice), rate, () => voice.voiceURI);
    setPicked(null);
    reader.current.start(text);
  };
  const whole = () => start(textBlocks(manuscript.current).map(block => block.textContent?.trim()).filter(Boolean).join("\n"));
  const label = active ? t.voice.dialogTitle + ", " + (state === "paused" ? t.status.paused : t.status.reading) : t.menu;
  return <>
    <button data-teacher-voice="" data-appearance-element="reader-voice" className={className} type="button" aria-haspopup="dialog" onClick={open} aria-label={label} title={label}
      onPointerDown={() => { snapshot.current = passage(manuscript.current); }}
      onPointerCancel={() => { snapshot.current = null; }} onKeyDown={() => { snapshot.current = null; }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {active ? <path d={state === "paused" ? "M7 4L20 12L7 20Z" : "M8 5v14M16 5v14"} /> : <path d="M11 4 5 9H2v6h3l6 5z M15 9a4 4 0 0 1 0 6 M18 5a9 9 0 0 1 0 14" />}
      </svg>
    </button>
    {(picked || notice) && <ReviewDialog title={t.voice.dialogTitle} close={() => { setPicked(null); setNotice(""); }}>
      <div className={styles.voice}>
        {active && <div className={styles.options}>
          <OglButton kind="soft" icon={state === "paused" ? "Play" : "Pause"} onClick={() => state === "paused" ? reader.current?.resume() : reader.current?.pause()}>
            {state === "paused" ? t.resume : t.pause}
          </OglButton>
          <OglButton kind="soft" icon="Square" onClick={() => { reader.current?.stop(); setPicked(null); }}>{t.voice.stopShort}</OglButton>
        </div>}
        {notice && <p role="status">{notice}</p>}
        {picked && (selected && typeof window.SpeechSynthesisUtterance === "function" ? <>
          <OglField name={t.voice.label}><select value={selected.voiceURI} onChange={event => setUri(event.target.value)}>
            {voices.map(v => <option key={v.voiceURI} value={v.voiceURI}>{v.name}</option>)}
          </select></OglField>
          <OglField name={t.voice.speed}><select value={rate} onChange={event => setRate(Number(event.target.value))}>
            {Array.from(new Set([0.8, 1, 1.15, 1.3, rate])).sort((a, b) => a - b).map(value =>
              <option key={value} value={value}>{value.toLocaleString("hr-HR")} ×</option>)}
          </select></OglField>
          {picked.selection && <OglEntry icon="TextSelect" title={t.selection} onClick={() => start(picked.selection)} />}
          <OglEntry icon="Pilcrow" title={t.paragraph} onClick={() => start(picked.paragraph)} />
          <OglEntry icon="FileText" title={t.voice.whole} onClick={whole} />
        </> : !notice && <p>{noVoice}</p>)}
      </div>
    </ReviewDialog>}
  </>;
}
