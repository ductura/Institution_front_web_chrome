"use client";

import { useEffect, useRef, useState } from "react";

import { readJournalScope } from "../../../../../../src/components/editor/EditorPage.scope";
import { parseInterfaceLocale, type InterfaceLocale } from "../../../../../../src/lib/i18n/locale";
import { markOnboardingSeen, onboardingKey, onboardingSeen } from "./seen";

/** ED-05 (NF2-P20): the guide opens by itself this long after the work opens, as in the prototype. */
export const ONBOARDING_DELAY_MS = 700;

/** The sheet the student writes in; the guide's delay starts once it is there. */
const EDITOR_SHEET = '.ProseMirror[contenteditable="true"]';
export type OnboardingClose = "finish" | "skip" | "dismiss";

const store = () => window.localStorage;

export function useEditorOnboarding() {
  const [locale, setLocale] = useState<InterfaceLocale>("hr");
  const [mode, setMode] = useState<"automatic" | "help" | null>(null);
  const [beside, setBeside] = useState(false);
  const openedFromHelp = useRef(false);
  const key = useRef<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const read = () => setLocale(parseInterfaceLocale(root.lang));
    const observer = new MutationObserver(read);
    observer.observe(root, { attributes: true, attributeFilter: ["lang"] });
    read();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let booted: MutationObserver | undefined;
    void readJournalScope().then((read) => {
      if (!active || read.kind !== "scope") return;
      const own = onboardingKey(read.scope);
      key.current = own;
      if (onboardingSeen(own, store)) return;
      const start = () => {
        timer = setTimeout(() => {
          if (active && !openedFromHelp.current && !onboardingSeen(own, store)) {
            // ED-STUD-VODIC-FOKUS: the guide that comes by itself never covers the text of the work: it hangs beside the
            // sheet as a short notice, without the scrim, whether or not the student is already writing.
            setBeside(true);
            setMode("automatic");
          }
        }, ONBOARDING_DELAY_MS);
      };
      // Prototype nf2.js afterBoot: the delay counts from the sheet being ready, not from the scope, so a slow
      // load never lets the guide arrive before the student could start writing.
      if (document.querySelector(EDITOR_SHEET) !== null) return start();
      booted = new MutationObserver(() => {
        if (document.querySelector(EDITOR_SHEET) === null) return;
        booted?.disconnect();
        start();
      });
      booted.observe(document.body, { childList: true, subtree: true });
    }).catch(() => { /* The guide remains available from Help. */ });
    return () => {
      active = false;
      booted?.disconnect();
      clearTimeout(timer);
    };
  }, []);

  return {
    locale,
    mode,
    /** True while the guide came by itself to a student who was writing: no scrim over the sheet they work in. */
    beside: mode === "automatic" && beside,
    openFromHelp: () => {
      openedFromHelp.current = true;
      setBeside(false);
      setMode("help");
    },
    /** Finishing or skipping marks the guide seen; Esc only closes it, so it comes back next time. */
    close: (how: OnboardingClose = "dismiss") => {
      if (how !== "dismiss" && key.current !== null) markOnboardingSeen(key.current, store);
      setMode(null);
    },
  };
}
