import { browserMarkStore, hasEnded, type SessionMark } from "@/client/session-marks";
import { useEffect, useRef, useState } from "react";

export function positionScope(tag: string | undefined, role: "student" | "teacher", id: string, revision?: number) {
  return tag ? JSON.stringify([tag, role, id, revision ?? "live"]) : null;
}

export function validPosition(value: string | null, total: number) {
  const index = Number(value);
  return Number.isSafeInteger(index) && index > 0 && index < total ? index : null;
}

// Keep one number per record in this tab. The raw session tag and work id never enter storage.
async function storageKey(scope: string, total: number) {
  const bytes = new TextEncoder().encode(JSON.stringify([scope, total]));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return "ductura.replay.step." + Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}

export function useReplayPosition(scope: string | null, total: number, open: boolean, index: number, session: SessionMark | null = null) {
  const tag = session?.tag;
  const at = session?.at;
  const [saved, setSaved] = useState<number | null>(null);
  const last = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!scope || total < 2) return;
    let active = true;
    let key: string | undefined;
    const ended = () => tag !== undefined && at !== undefined && hasEnded(browserMarkStore(), { tag, at });
    const flush = () => {
      if (!key || last.current === undefined) return;
      try {
        const value = validPosition(String(last.current), total);
        if (value === null || ended()) sessionStorage.removeItem(key);
        else sessionStorage.setItem(key, String(value));
      } catch { /* Storage is optional. */ }
    };
    void storageKey(scope, total).then(name => {
      if (!active) return;
      if (ended()) return;
      key = name;
      if (last.current === undefined) setSaved(validPosition(sessionStorage.getItem(key), total));
      else flush();
    }).catch(() => { /* Keep the position in memory only. */ });
    window.addEventListener("pagehide", flush);
    return () => {
      active = false;
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [scope, total, tag, at]);
  useEffect(() => {
    if (open) last.current = index;
    else if (last.current !== undefined) setSaved(validPosition(String(last.current), total));
  }, [open, index, total]);
  return saved;
}
