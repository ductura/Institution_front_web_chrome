"use client";

// POST-WEB-EDITOR-POSTAVKE: the editor's personal keys (settings.personal.*) joined to the copy this
// browser keeps. Once signed in the server's value wins; the local copy serves work without the network.
// A choice made before the keys existed moves to the account once, if the account never chose.
import { useEffect } from "react";

import { usePersonalSetting, type PersonalSettingView } from "../../settings/personal/use-personal-setting";
import { personalStore, type PersonalStore } from "../../settings/personal/store";
import type { ReadingStore, ReadingWidth } from "../../shared/reading-prefs";
import { READ_ALOUD_DEFAULT_RATE } from "../read-aloud/controller";
import { isRateStep, isReadingSynced, markReadingSynced, readAloudRate, setReadAloudRate, subscribeReadAloudRate } from "./rate-store";

export const EDITOR_KEYS = {
  spellcheck: "editor.spellcheck",
  lineWidth: "editor.line_width",
  focusDefault: "editor.focus_default",
  wordCount: "editor.word_count",
  readingRate: "editor.reading_rate",
} as const;

const LINE_WIDTHS: Record<ReadingWidth, string> = { narrow: "usko", standard: "uobicajeno", wide: "siroko" };

const widthOf = (value: unknown): ReadingWidth =>
  (Object.keys(LINE_WIDTHS) as ReadingWidth[]).find((width) => LINE_WIDTHS[width] === value) ?? "standard";

/** A setting this browser also keeps: how it is read and written here, in the words of the contract. */
type Mirror = {
  readonly key: string;
  readonly fallback: string;
  readonly local: () => string;
  readonly apply: (value: unknown) => void;
  readonly subscribe: (listener: () => void) => () => void;
};

function mirrorsOf(reading: ReadingStore): readonly Mirror[] {
  return [
    {
      key: EDITOR_KEYS.lineWidth,
      fallback: LINE_WIDTHS.standard,
      local: () => LINE_WIDTHS[reading.get().width],
      apply: (value) => void reading.set("width", widthOf(value)),
      subscribe: (listener) => reading.subscribe(listener),
    },
    {
      key: EDITOR_KEYS.readingRate,
      fallback: String(READ_ALOUD_DEFAULT_RATE),
      local: () => String(readAloudRate()),
      apply: (value) => {
        const rate = Number(value);
        setReadAloudRate(isRateStep(rate) ? rate : READ_ALOUD_DEFAULT_RATE);
      },
      subscribe: (listener) => subscribeReadAloudRate(listener),
    },
  ];
}

/** Keeps the local line width and speed and the account's values together; returns the function that stops it. */
export function connectEditorSettings(reading: ReadingStore, personal: PersonalStore): () => void {
  const mirrors = mirrorsOf(reading).map((mirror) => ({
    ...mirror,
    seen: undefined as string | undefined, // the server value already dealt with
    wanted: mirror.local(), // the last value chosen or applied here
    inflight: 0,
    queue: Promise.resolve(),
  }));
  type Tracked = (typeof mirrors)[number];
  let applying = false;
  let stopped = false;
  // Read once, so every key gets its chance to move before the copy counts as matched.
  let synced = isReadingSynced();
  const waiting = new Set<string>(); // keys whose move to the account is not kept yet

  const send = (m: Tracked, value: string) => {
    m.wanted = value;
    m.inflight += 1;
    // One after another, so the account ends on the last choice.
    m.queue = m.queue.then(async () => {
      const result = await personal.save(m.key, value);
      m.inflight -= 1;
      if (stopped) return;
      const row = personal.snapshot().values.get(m.key);
      if (result === "saved") waiting.delete(m.key);
      // Not kept: the choice stays on this screen, and the old server value is not put back over it.
      else if (row !== undefined) m.seen = String(row.value);
      if (m.inflight === 0) receive();
    });
  };

  const receive = () => {
    const state = personal.snapshot();
    // The cached copy and a signed-out page change nothing: the local copy holds.
    if (state.origin !== "server") {
      if (state.origin === "none") for (const m of mirrors) m.seen = undefined;
      return;
    }
    let answered = false;
    for (const m of mirrors) {
      const row = state.values.get(m.key);
      if (row === undefined) continue;
      answered = true;
      const value = String(row.value);
      if (m.inflight > 0 || value === m.seen) continue;
      const first = m.seen === undefined;
      m.seen = value;
      const local = m.local();
      if (first && !synced && row.source === "default" && local !== m.fallback) {
        waiting.add(m.key);
        send(m, local);
      } else if (value !== local) {
        applying = true;
        m.apply(row.value);
        applying = false;
        m.wanted = m.local();
      }
    }
    if (answered && waiting.size === 0 && !synced) {
      synced = true;
      markReadingSynced();
    }
  };

  const stops = mirrors.map((m) =>
    m.subscribe(() => {
      const value = m.local();
      if (!applying && value !== m.wanted) send(m, value);
    }),
  );
  stops.push(personal.subscribe(receive));
  receive();
  return () => {
    stopped = true;
    for (const stop of stops) stop();
  };
}

export type EditorSettings = {
  readonly spellcheck: PersonalSettingView<boolean>;
  readonly focusDefault: PersonalSettingView<boolean>;
  readonly wordCount: PersonalSettingView<boolean>;
  readonly lineWidth: PersonalSettingView<string>;
  readonly readingRate: PersonalSettingView<string>;
};

/** The five editor keys for the dialog and the settings section; also keeps the local copy in step. */
export function useEditorSettings(reading: ReadingStore, store: PersonalStore = personalStore()): EditorSettings {
  useEffect(() => connectEditorSettings(reading, store), [reading, store]);
  return {
    spellcheck: usePersonalSetting(EDITOR_KEYS.spellcheck, true, store),
    focusDefault: usePersonalSetting(EDITOR_KEYS.focusDefault, false, store),
    wordCount: usePersonalSetting(EDITOR_KEYS.wordCount, true, store),
    lineWidth: usePersonalSetting(EDITOR_KEYS.lineWidth, LINE_WIDTHS.standard, store),
    readingRate: usePersonalSetting(EDITOR_KEYS.readingRate, String(READ_ALOUD_DEFAULT_RATE), store),
  };
}
