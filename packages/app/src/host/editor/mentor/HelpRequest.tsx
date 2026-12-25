"use client";

// R-38: the student says they are stuck. Nothing is measured and nobody is told anything until the student presses the button; what
// leaves is the ordinary message of the work, shown word for word before it is sent.
import { Button } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { helpRequestHr as t } from "./help-request.messages.hr";
import type { PrepPort, SendOutcome } from "./prep-port";

export function HelpRequest({ chapter, send }: { /** The heading the cursor stands under; null when there is none. */ chapter: string | null; send: PrepPort["send"] }) {
  const [state, setState] = useState<"idle" | "sending" | SendOutcome>("idle");
  const [sent, setSent] = useState("");
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const text = t.text(chapter);
  // The same words are not sent twice in a row; under another chapter they are another message.
  const done = state === "sent" && sent === text;
  const press = async () => {
    setState("sending");
    const outcome = await send(text).catch(() => "failed" as const);
    if (!live.current) return;
    setSent(outcome === "sent" ? text : "");
    setState(outcome);
  };
  return (
    <div data-help-request="">
      <p>{t.preview} <q>{text}</q></p>
      <Button size="dense" tone="secondary" busy={state === "sending"} disabled={done} onClick={() => void press()}>{t.send}</Button>
      <p role="status">{done ? t.sent : ""}</p>
      {(state === "failed" || state === "signedOut") && <p role="alert">{t[state]}</p>}
    </div>
  );
}
