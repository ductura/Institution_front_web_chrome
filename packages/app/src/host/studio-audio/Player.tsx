import { Button } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";
import { isClip } from "@/client/audio-check";
import styles from "./audio.module.css";

// Play bytes already returned by the authenticated client, never an external URL.
export function Player({ clip, allowed }: { clip: string; allowed?: () => Promise<boolean> }) {
  const active = useRef<AudioContext | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "error">("idle");
  const [elapsed, setElapsed] = useState(0);
  function stop() {
    void active.current?.close();
    active.current = null;
  }
  useEffect(() => {
    const hide = () => { if (document.hidden) { stop(); setState("idle"); } };
    document.addEventListener("visibilitychange", hide);
    return () => { stop(); document.removeEventListener("visibilitychange", hide); };
  }, [clip]);
  useEffect(() => {
    if (state !== "playing") return;
    const at = Date.now();
    const timer = setInterval(() => setElapsed(Math.floor((Date.now() - at) / 1000)), 250);
    return () => clearInterval(timer);
  }, [state]);

  async function toggle() {
    if (active.current) { stop(); setState("idle"); return; }
    if (!isClip(clip)) { setState("error"); return; }
    let ctx: AudioContext | undefined;
    try {
      ctx = new AudioContext();
      active.current = ctx;
      const player = ctx;
      setState("loading");
      await player.resume();
      if (allowed && !await allowed()) {
        if (active.current === player) { stop(); setState("idle"); }
        return;
      }
      if (active.current !== player) return;
      const data = atob(clip.slice(clip.indexOf(",") + 1));
      const buffer = await player.decodeAudioData(Uint8Array.from(data, c => c.charCodeAt(0)).buffer);
      if (active.current !== player) return;
      const source = player.createBufferSource();
      source.buffer = buffer;
      source.connect(player.destination);
      source.onended = () => { if (active.current === player) { stop(); setState("idle"); } };
      source.start();
      setElapsed(0);
      setState("playing");
    } catch {
      if (!ctx || active.current === ctx) { stop(); setState("error"); }
    }
  }

  return <div className={styles.row}>
    <Button size="dense" tone="secondary" disabled={state === "loading"} onClick={() => void toggle()}>
      {state === "playing" ? "Zaustavi" : state === "loading" ? "Učitavam…" : "Preslušaj"}
    </Button>
    {state === "playing" && <span role="timer">{Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}</span>}
    {state === "error" && <span role="alert">Snimka se ne može reproducirati.</span>}
  </div>;
}
