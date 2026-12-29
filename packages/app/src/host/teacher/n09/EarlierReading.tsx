import { useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";

import { ReplayDialog, CloseButton } from "./ReplayDialog";
import { earlierMessages as m } from "./earlier.messages.hr";
import styles from "./EarlierReading.module.css";

/** No player, history, links or later labels are mounted behind the dialog. */
export function EarlierReading({ n, text, current, onClose }: {
  n: number; text: string; current: () => boolean; onClose: () => void;
}) {
  const [hidden, setHidden] = useState(false);
  const [denied, setDenied] = useState(false);
  useLayoutEffect(() => {
    const hide = () => flushSync(() => setHidden(true));
    const check = () => {
      if (!current()) flushSync(() => setDenied(true));
      else if (document.visibilityState === "hidden") hide();
    };
    window.addEventListener("pagehide", hide);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [current]);
  if (denied || !current()) return <p role="alert">{m.hidden}</p>;
  return <div className="rp-izvan">
    <ReplayDialog title={m.title(n)} sheet onClose={() => {
      if (current()) onClose();
      else setDenied(true);
    }}>
      {hidden ? <p role="status">{m.hidden}</p> : <>
        <p>{m.scope}</p>
        <p>{m.limits}</p>
        <article className={styles.sheet} aria-label={m.title(n)}>{text || m.empty}</article>
      </>}
      <CloseButton>{m.back}</CloseButton>
    </ReplayDialog>
  </div>;
}
