"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Button } from "@ductura/ui";
import { watchSessionEnd } from "@/client/session-end";
import { browserMarkStore, currentSession, CURRENT_KEY } from "@/client/session-marks";
import { neighbours, readCopies, type CopyFields, type HistoryCall, type StudentHistory } from "./contract";
import { useAfterWords } from "./words";

type Props = { assignmentId: string; history: StudentHistory; historyCall: () => HistoryCall };
type Selection = { attempt: number; history: StudentHistory; copies: readonly CopyFields[] | null | "loading" };

export default function HistoryCopies({ assignmentId, history, historyCall }: Props) {
  const [selected, setSelected] = useState<Selection | null>(null);
  const marker = useRef<symbol | null>(null);
  const allowed = useRef<() => boolean>(() => false);
  const panel = useId();
  const t = useAfterWords()?.history;
  function close() {
    marker.current = null;
    setSelected(null);
  }
  useLayoutEffect(() => {
    const tag = () => currentSession(browserMarkStore());
    const mark = tag();
    const suspend = () => flushSync(close);
    let watching = false;
    const watcher = watchSessionEnd(mark, () => { if (watching) suspend(); });
    watching = true;
    const storage = (e: StorageEvent) => {
      if ((e.key === null || e.key === CURRENT_KEY) && mark?.tag !== tag()?.tag) suspend();
    };
    allowed.current = () => !!mark && !watcher.ended() && !document.hidden && tag()?.tag === mark.tag;
    window.addEventListener("storage", storage);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", suspend);
    document.addEventListener("visibilitychange", suspend);
    return () => {
      marker.current = null;
      watcher.close();
      window.removeEventListener("storage", storage);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("pageshow", suspend);
      document.removeEventListener("visibilitychange", suspend);
    };
  }, [history, assignmentId]);

  const open = selected?.history === history ? selected : null;
  async function toggle(attempt: number) {
    if (open?.attempt === attempt) return close();
    const token = Symbol();
    marker.current = token;
    setSelected({ attempt, history, copies: "loading" });
    const copies = allowed.current() ? await readCopies(historyCall(), assignmentId, history, attempt) : null;
    if (marker.current === token) setSelected({ attempt, history, copies: allowed.current() ? copies : null });
  }
  const attempts = neighbours(history);
  if (!t || !attempts.length) return null;
  return <div>
    {attempts.map(n => <Button key={n} tone="quiet" aria-expanded={open?.attempt === n}
      aria-controls={panel} onClick={() => void toggle(n)}>
      {t.compare.replace("{first}", String(n)).replace("{next}", String(n + 1))}
    </Button>)}
    <div id={panel} aria-live="polite">
      {open && (open.copies === "loading" ? <p>{t.loading}</p> : !open.copies ? <p>{t.cannotCompare}</p> : <>
        <p>{t.compareHow}</p>
        {open.copies.map(copy => <div key={copy.submissionId}>
          <strong>{t.copy.replace("{n}", String(copy.attempt)).replace("{v}", String(copy.revision))}</strong>
          <dl>
            <dt>{t.number}</dt><dd><code>{copy.submissionId}</code></dd>
            <dt>{t.hash}</dt><dd><code>{copy.artifactSha256}</code></dd>
          </dl>
        </div>)}
        <p>{t.compareLimit}</p>
      </>)}
    </div>
  </div>;
}
