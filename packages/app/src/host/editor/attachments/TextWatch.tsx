"use client";

import { useEffect } from "react";

import { useLocalSaveRead, useLocalUnconfirmed } from "@/components/editor/LocalDocument";

/**
 * GR-85: where the text stands, as far as a queued attachment cares.
 * `sending` goes by itself; `stuck` and `conflict` do not; `elsewhere` is a tab
 * that does not write the work.
 */
export type TextStatus = "confirmed" | "sending" | "stuck" | "conflict" | "elsewhere" | "signedOut";

export function textStatusOf(
  { phase, state, awaitingReply }: { phase: string; state: string | null; awaitingReply: boolean },
  unconfirmed: boolean,
): TextStatus {
  if (phase === "signed-out") return "signedOut";
  if (phase === "blocked") return "elsewhere";
  if (phase === "loading") return "sending";
  if (phase !== "ready") return "stuck";
  if (!unconfirmed) return "confirmed";
  if (state === "CONFLICT") return "conflict";
  // ERROR that no reply is awaited for: a refused row, a stopped recorder or a local failure.
  return state === "RECOVERY_REQUIRED" || (state === "ERROR" && !awaitingReply) ? "stuck" : "sending";
}

export function TextWatch({ onChange }: { onChange: (status: TextStatus) => void }) {
  const read = useLocalSaveRead();
  const status = textStatusOf(read, useLocalUnconfirmed().unconfirmed);
  useEffect(() => { onChange(status); }, [status, onChange]);
  return null;
}
