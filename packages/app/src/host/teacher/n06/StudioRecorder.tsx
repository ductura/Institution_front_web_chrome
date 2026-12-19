import { Button, Dialog } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

// Only a user gesture in this top-level dialog can open the microphone. The
// opaque Studio iframe receives the completed clip, never a MediaStream.
const duration = 35;
const limit = 310_000;
const failure = "Snimanje nije uspjelo. Provjeri dopuštenje za mikrofon ili dodaj zvučnu datoteku.";
type State = "idle" | "request" | "record" | "finish" | "error";

export function StudioRecorder({ close }: { close: (clip: Blob | null) => void }) {
  const [phase, setPhase] = useState<State>("idle");
  const [seconds, setSeconds] = useState(0);
  const cancel = useRef<(() => void) | null>(null);
  const finish = useRef<(() => void) | null>(null);
  useEffect(() => {
    const hide = () => { if (document.hidden) cancel.current?.(); };
    const leave = () => cancel.current?.();
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", leave);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, []);

  async function start() {
    if (cancel.current || document.hidden) return;
    let live = true;
    let stream: MediaStream | undefined;
    let recorder: MediaRecorder | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let watch: ReturnType<typeof setInterval>;
    const release = () => {
      clearTimeout(timer);
      clearInterval(watch);
      stream?.getTracks().forEach(track => track.stop());
      stream = undefined;
    };
    function abort() {
      live = false;
      release();
      cancel.current = null;
      finish.current = null;
    }
    function fail() {
      if (!live) return;
      abort();
      setPhase("error");
    }
    function stop() {
      if (!live || recorder?.state !== "recording") return;
      setPhase("finish");
      try { recorder.stop(); } catch { fail(); }
      release();
    }
    cancel.current = () => { abort(); setPhase("idle"); };
    setPhase("request");
    setSeconds(0);
    try {
      if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return fail();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!live || document.hidden) return release();
      recorder = new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      const chunks: Blob[] = [];
      let size = 0;
      recorder.ondataavailable = ({ data }) => {
        if (!live || !data.size) return;
        size += data.size;
        if (size > limit) return fail();
        chunks.push(data);
        if (size > 260_000) stop();
      };
      recorder.onerror = fail;
      recorder.onstop = () => {
        if (!live) return;
        if (!size) return fail();
        abort();
        close(new Blob(chunks, { type: recorder?.mimeType || chunks[0]?.type || "audio/webm" }));
      };
      finish.current = stop;
      recorder.start(500);
      setPhase("record");
      const at = Date.now();
      watch = setInterval(() => setSeconds(Math.min(duration, Math.floor((Date.now() - at) / 1000))), 250);
      timer = setTimeout(stop, duration * 1000);
    } catch { fail(); }
  }

  function discard() {
    cancel.current?.();
    close(null);
  }

  return <Dialog open title="Glasovna bilješka" onClose={discard} actions={<>
    <Button tone="quiet" onClick={discard}>Odustani</Button>
    {phase === "record"
      ? <Button onClick={() => finish.current?.()}>Zaustavi</Button>
      : <Button disabled={phase === "request" || phase === "finish"} onClick={() => void start()}>Pokreni snimanje</Button>}
  </>}>
    <p>Snimi do 35 sekundi. Snimku možeš preslušati u Studiju prije dodavanja bilješke.</p>
    {phase === "request" && <p role="status">Čekam dopuštenje za mikrofon…</p>}
    {phase === "record" && <p role="status">Snimanje u tijeku <time>00:{String(seconds).padStart(2, "0")}</time></p>}
    {phase === "finish" && <p role="status">Pripremam snimku…</p>}
    {phase === "error" && <p role="alert">{failure}</p>}
  </Dialog>;
}
