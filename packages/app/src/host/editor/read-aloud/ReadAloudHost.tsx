"use client";

// WEB-V20-NAGLAS-UREDNIK: reading aloud from the editor. Mounted inside the LocalDocumentProvider (sessionControls of
// the work page, next to MarksHost): it registers the "sentence being read" decoration, owns one reading per editor
// and stops it on Escape. It only reads the document; it never changes it and writes nothing to the journal.
import { useEffect, useRef, useSyncExternalStore } from "react";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { openEscLayer } from "@/components/editor/esc-layers";
import { createReadAloud, type ReadAloudController, type ReadAloudState } from "./controller";
import { docRangeOf, readAloudPlugin, READ_ALOUD_KEY, setReadHighlight, sourceOfScope, type ReadScope, type ReadSource } from "./highlight";
import type { ReadAloudHost as SpeechHost } from "./support";
import { readAloudHr as t } from "./messages.hr";
import { readAloudRate } from "../reading-settings/rate-store";
import { useShortcutSettings } from "../../shell/shortcuts/use-shortcut-settings";
import { useStudentToast } from "../../student/toast/StudentToasts";
import { getVoiceURI } from "../ogl-alati/voice-store";

type EditorLike = Parameters<typeof sourceOfScope>[0] extends infer S
  ? { state: S; view: { dispatch(tr: never): void }; isDestroyed: boolean }
  : never;

export type ReadNotice = keyof typeof t.status | null;
/** `refused` counts the attempts turned down for lack of a local voice, so each one is shown again. */
export type ReadSnapshot = { state: ReadAloudState; notice: ReadNotice; refused: number };

export type EditorReading = {
  read(scope: ReadScope): boolean;
  pause(): void;
  resume(): void;
  stop(): void;
  snapshot(): ReadSnapshot;
  subscribe(listener: () => void): () => void;
};

/** One reading over one editor. Pure of React so it can be tested with a fake `speechSynthesis`. */
export function createEditorReading(editor: EditorLike, speech: SpeechHost = globalThis as SpeechHost): EditorReading {
  const listeners = new Set<() => void>();
  let notice: ReadNotice = null;
  let source: ReadSource | null = null;
  let refused = 0;
  let snap: ReadSnapshot = { state: "idle", notice: null, refused };
  const emit = () => {
    const next: ReadSnapshot = { state: controller.state, notice, refused };
    if (next.state !== snap.state || next.notice !== snap.notice || next.refused !== snap.refused) {
      snap = next;
      listeners.forEach((l) => l());
    }
  };
  const controller: ReadAloudController = createReadAloud({
    onChunkStart: (chunk) => {
      if (!source) return;
      setReadHighlight(editor as never, docRangeOf(source, chunk.start, chunk.end));
      emit();
    },
    onStateChange: () => emit(),
    onFinish: (reason) => {
      source = null;
      setReadHighlight(editor as never, null);
      notice = reason === "completed" ? "finished" : reason === "stopped" ? "stopped" : "failed";
      emit();
    },
  }, speech, undefined, getVoiceURI);
  notice = controller.state === "unsupported" ? "unsupported" : null;
  snap = { state: controller.state, notice, refused };

  return {
    read(scope) {
      if (editor.isDestroyed) return false;
      if (controller.state === "unsupported") { notice = "unsupported"; emit(); return false; }
      const next = sourceOfScope(editor.state as never, scope);
      if (!next || !next.text.trim()) {
        notice = scope === "selection" ? "noSelection" : "noText";
        emit();
        return false;
      }
      const previous = source;
      source = next;
      notice = null;
      controller.setRate(readAloudRate()); // the speed chosen in "Prikaz i čitanje"
      const started = controller.start(next.text);
      if (!started) {
        source = previous;
        notice = controller.voiceMissing ? "noVoice" : "noText";
        if (controller.voiceMissing) refused += 1;
      }
      emit();
      return started;
    },
    pause() { controller.pause(); emit(); },
    resume() { controller.resume(); emit(); },
    stop() { controller.stop(); emit(); }, // the core wakes a paused synthesiser itself (#645)
    snapshot: () => snap,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}

const sessions = new WeakMap<object, EditorReading>();

/** The reading of this editor (created on first use), shared by the host and the toolbar menu. */
export function readingOf(editor: object & EditorLike): EditorReading {
  let found = sessions.get(editor);
  if (!found) { found = createEditorReading(editor); sessions.set(editor, found); }
  return found;
}

const IDLE: ReadSnapshot = { state: "idle", notice: null, refused: 0 };

export function useEditorReading(editor: (object & EditorLike) | null): ReadSnapshot {
  return useSyncExternalStore(
    (listener) => (editor ? readingOf(editor).subscribe(listener) : () => undefined),
    () => (editor ? readingOf(editor).snapshot() : IDLE),
    () => IDLE,
  );
}

type Bindable = EditorLike & {
  registerPlugin(plugin: unknown): void;
  unregisterPlugin(key: unknown): void;
  on(event: "update", fn: () => void): unknown;
  off(event: "update", fn: () => void): unknown;
};

/** Text of the live region for a snapshot. */
export function statusText(snap: ReadSnapshot): string {
  const text = snap.notice ? t.status[snap.notice] : snap.state === "reading" ? t.status.reading : snap.state === "paused" ? t.status.paused : "";
  return text;
}

/**
 * Registers the highlight plugin, Escape, the pause key and the stop-on-edit; returns the cleanup. A reading is a
 * background layer of Escape while it runs or is paused, so an Escape that another control already used (menu, dialog)
 * is not ours. Alt+Shift+P pauses and resumes (ED-POB-60), unless the person switched shortcuts off (`keysOn`).
 */
export function bindReading(editor: Bindable, reading: EditorReading, openLayer: typeof openEscLayer = openEscLayer, keysOn: () => boolean = () => true): () => void {
  editor.registerPlugin(readAloudPlugin());
  const active = () => { const state = reading.snapshot().state; return state === "reading" || state === "paused"; };
  let layer: (() => void) | null = null;
  const onState = () => {
    if (active()) layer ??= openLayer(() => reading.stop(), { background: true, returnTo: false });
    else { layer?.(); layer = null; }
  };
  const unsubscribe = reading.subscribe(onState);
  onState();
  // The read positions are those of the text when reading began: an edit ends the reading instead of highlighting stale text.
  const onUpdate = () => { if (active()) reading.stop(); };
  editor.on("update", onUpdate);
  // By the physical key: Option+Shift+P types another character on a Mac.
  const onKey = (event: KeyboardEvent) => {
    if (event.code !== "KeyP" || !event.altKey || !event.shiftKey || event.ctrlKey || event.metaKey) return;
    if (event.defaultPrevented || event.repeat || !active() || !keysOn()) return;
    event.preventDefault();
    if (reading.snapshot().state === "paused") reading.resume(); else reading.pause();
  };
  globalThis.addEventListener?.("keydown", onKey);
  return () => {
    globalThis.removeEventListener?.("keydown", onKey);
    editor.off("update", onUpdate);
    reading.stop();
    unsubscribe();
    layer?.();
    if (!editor.isDestroyed) editor.unregisterPlugin(READ_ALOUD_KEY);
  };
}

export function ReadAloudHost() {
  const editor = useLocalEditor();
  const { settings } = useShortcutSettings();
  const keysOn = useRef(settings.enabled);
  useEffect(() => { keysOn.current = settings.enabled; }, [settings.enabled]);
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    return bindReading(editor as never, readingOf(editor as never), openEscLayer, () => keysOn.current);
  }, [editor]);
  const snap = useEditorReading((editor as never) ?? null);
  // The missing voice is also a toast, so it is seen and not only heard: it stays until it is closed.
  const toast = useStudentToast();
  useEffect(() => {
    if (snap.refused > 0) toast(t.status.noVoice, "error");
  }, [snap.refused, toast]);
  if (!editor || editor.isDestroyed) return null;
  // One polite live region: the screen reader hears the state.
  return <span role="status" aria-live="polite" data-read-aloud-status="">{statusText(snap)}</span>;
}
