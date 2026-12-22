"use client";

import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState } from "react";

import { createDictationPort, type DictationPort } from "@/client/dictation";
import { useOnline } from "@/client/online-status";
import { watchSessionEnd } from "@/client/session-end";
import { browserMarkStore, currentSession } from "@/client/session-marks";

import { addonsMessages as t } from "../messages.hr";
import { insertDictatedPhrase } from "./insert-dictated";
import { microphoneSupported, openMicrophone, type OpenMicrophone } from "./microphone";
import { setDictationRunning } from "./running";
import { startDictation, type Dictation, type DictationEnd, type DictationPhase } from "./session";

/** What the toolbar shows: nothing at all (null) unless the server offers dictation for this work. */
export type DictationAction = { readonly label: string; readonly disabled: boolean; readonly toggle: () => void };

type Options = {
  readonly editor: Editor | null;
  readonly documentId: string | undefined;
  /** Whether the work takes changes now, as the toolbar sees it. */
  readonly writable: boolean;
  readonly say: (message: string, tone?: "error") => void;
  readonly makePort?: (documentId: string) => DictationPort;
  readonly microphone?: OpenMicrophone;
  readonly supported?: () => boolean;
};

const canWrite = (editor: Editor | null): boolean => !!editor && !editor.isDestroyed && editor.isEditable;

/** Ends that need no words: the student stopped it, or the page is going away. */
const SILENT: ReadonlySet<DictationEnd> = new Set(["stopped", "closed"]);

/**
 * Dictation for one open work, without a look of its own. The microphone turns off when this part of the page or the
 * page itself closes, when the browser loses the network, when the session ends (here or in another tab), when another
 * work opens and when this one stops taking changes.
 */
export function useDictation({
  editor, documentId, writable, say, makePort = createDictationPort, microphone = openMicrophone, supported = microphoneSupported,
}: Options): DictationAction | null {
  const online = useOnline();
  /** The work the server offers dictation for. */
  const [offeredFor, setOfferedFor] = useState<string | null>(null);
  const [phase, setPhase] = useState<DictationPhase | null>(null);
  const running = useRef<Dictation | null>(null);
  /** The works already answered for; a question that got no answer is asked again when the network is back. */
  const asked = useRef<string | null>(null);
  const latest = useRef({ say, makePort, microphone, supported });
  latest.current = { say, makePort, microphone, supported };

  useEffect(() => {
    if (!documentId || !writable || !online || asked.current === documentId || !latest.current.supported()) return;
    let left = false;
    void latest.current.makePort(documentId).offered().then((answer) => {
      if (left || answer === "unknown") return;
      asked.current = documentId;
      setOfferedFor(answer === "yes" ? documentId : null);
    }, () => undefined);
    return () => { left = true; };
  }, [documentId, writable, online]);

  useEffect(() => { if (!online) running.current?.end("offline"); }, [online]);
  useEffect(() => { if (!writable) running.current?.end("refused"); }, [writable]);
  useEffect(() => {
    const leave = () => running.current?.end("closed");
    window.addEventListener("pagehide", leave);
    return () => { window.removeEventListener("pagehide", leave); leave(); };
  }, [editor, documentId]);

  const toggle = useCallback(() => {
    if (running.current) return running.current.stop();
    if (!documentId || !canWrite(editor)) return;
    // One microphone for the page, and none for a session that has already ended.
    let dictation: Dictation | null = null;
    let ended = false;
    const session = watchSessionEnd(currentSession(browserMarkStore()), () => { ended = true; dictation?.end("closed"); });
    if (ended) return session.close();
    dictation = startDictation({
      port: latest.current.makePort(documentId),
      openMicrophone: latest.current.microphone,
      canWrite: () => canWrite(editor),
      write: (phrase) => editor?.view.composing ? "later" : insertDictatedPhrase(editor, phrase),
      onPhase: (next) => {
        setPhase(next);
        setDictationRunning(next === "listening" ? () => running.current?.stop() : null);
        if (next === "listening") latest.current.say(t.dictating);
      },
      onEnd: (reason) => {
        running.current = null;
        session.close();
        setDictationRunning(null);
        setPhase(null);
        if (reason === "unavailable") setOfferedFor(null);
        if (!SILENT.has(reason)) latest.current.say(t.dictationEnd[reason as Exclude<DictationEnd, "stopped" | "closed">], "error");
      },
    });
    running.current = dictation;
    editor?.commands.focus();
  }, [editor, documentId]);

  if (!documentId || offeredFor !== documentId || (!writable && phase === null)) return null;
  return {
    label: phase === null ? t.dictate : phase === "finishing" ? t.dictateFinishing : t.dictateStop,
    disabled: phase === "finishing",
    toggle,
  };
}
