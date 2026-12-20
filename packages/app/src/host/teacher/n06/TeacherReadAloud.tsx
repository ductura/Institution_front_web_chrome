"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { OglModal, OglNote } from "@/components/editor/ogl-modal/OglModal";
import { createReadAloud, type ReadAloudController } from "../../editor/read-aloud/controller";
import { readAloudHr as t } from "../../editor/read-aloud/messages.hr";
import type { ReadAloudHost } from "../../editor/read-aloud/support";
import { readAloudRate } from "../../editor/reading-settings/rate-store";
import { getVoiceURI } from "../../editor/ogl-alati/voice-store";

const noVoice = "Za čitanje na ovom uređaju potreban je instaliran lokalni hrvatski glas. Možeš koristiti i čitač zaslona svojeg uređaja.";

/** Pin local voices for the entire reading, including later chunks. Never use a remote default for student work. */
function localHost(): ReadAloudHost | null {
  const synth = window.speechSynthesis;
  const voices = synth?.getVoices().filter(v => v.localService && /^hr([-_]|$)/i.test(v.lang));
  if (!voices?.length || !window.SpeechSynthesisUtterance) return null;
  return {
    SpeechSynthesisUtterance: window.SpeechSynthesisUtterance,
    speechSynthesis: {
      getVoices: () => voices,
      speak: utterance => synth.speak(utterance as SpeechSynthesisUtterance),
      pause: () => synth.pause(), resume: () => synth.resume(), cancel: () => synth.cancel(),
    },
  } as ReadAloudHost;
}

export function TeacherReadAloud({ manuscript, className }: { manuscript: RefObject<HTMLElement | null>; className?: string }) {
  const reader = useRef<ReadAloudController | null>(null);
  const [active, setActive] = useState(false);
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
  const toggle = () => {
    if (active) return reader.current?.stop();
    const blocks = manuscript.current?.querySelectorAll<HTMLElement>("[data-node-id]") ?? [];
    const text = Array.from(blocks, block => block.textContent?.trim()).filter(Boolean).join("\n");
    if (!text) return setNotice(t.status.noText);
    const host = localHost();
    if (!host) return setNotice(noVoice);
    reader.current = createReadAloud({
      onStateChange: state => setActive(state === "reading"),
      onFinish: reason => { if (reason === "failed") setNotice(t.status.failed); },
    }, host, readAloudRate(), getVoiceURI);
    reader.current.start(text);
  };
  const label = active ? t.stop : t.menu;
  return <>
    <button className={className} type="button" onClick={toggle} aria-label={label} title={label}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {active ? <rect x="4" y="4" width="16" height="16" rx="2" /> : <path d="M11 4 5 9H2v6h3l6 5z M15 9a4 4 0 0 1 0 6 M18 5a9 9 0 0 1 0 14" />}
      </svg>
    </button>
    {notice && createPortal(<OglModal title={t.voice.dialogTitle} onClose={() => setNotice("")}><OglNote>{notice}</OglNote></OglModal>, document.body)}
  </>;
}
