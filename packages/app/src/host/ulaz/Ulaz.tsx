"use client";

import { EntryScreen, type EntryPhase } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import { readAppState, stopCovers } from "./app-state";
import { messagesHr as t } from "./messages.hr";

/** How long the 100 % and the fade of EntryScreen.module.css take before the screen leaves the page. */
const FADE_MS = 480;

/**
 * DIZ-ULAZ-D: the entry screen in the root layout. The server sends it with the page, so it fills while the code
 * arrives; this component's mount is the moment React has loaded. Running, it shows 100 % and leaves the page
 * (removed, not hidden, so no status stays behind); stopped, it stays and the page under it is not rendered.
 */
export default function Ulaz({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<EntryPhase | "gotovo">("puni");
  const [reason, setReason] = useState<string>();

  useEffect(() => {
    let live = true;
    readAppState()
      .catch(() => ({ kind: "running" as const }))
      .then((state) => {
        if (!live) return;
        // OPER-PREKIDAC: the switch's own page stays reachable while stopped, so the operator can start the app again.
        if (state.kind === "stopped" && stopCovers(state, globalThis.location?.pathname ?? "")) {
          setReason(state.reason);
          setPhase("zaustavljeno");
        } else {
          setPhase("spremno");
        }
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (phase !== "spremno") return;
    const id = setTimeout(() => setPhase("gotovo"), FADE_MS);
    return () => clearTimeout(id);
  }, [phase]);

  // Stopped, the app leaves the page with its requests, so nothing behind the screen stays in reach.
  if (phase === "zaustavljeno") return <EntryScreen {...props(phase, reason)} />;
  return (
    <>
      {children}
      {phase === "gotovo" ? null : <EntryScreen {...props(phase, reason)} />}
    </>
  );
}

function props(phase: EntryPhase, reason: string | undefined) {
  return {
    phase,
    loadingLabel: t.loading,
    slowNote: t.slow,
    stoppedTitle: t.stoppedTitle,
    stoppedBody: t.stoppedBody,
    reasonLabel: t.reason,
    reason,
  };
}
