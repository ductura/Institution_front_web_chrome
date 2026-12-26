"use client";

import { Button, Details } from "@ductura/ui";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { createApi } from "@/client/api";
import { watchSessionEnd, type SessionWatch } from "@/client/session-end";
import { browserMarkStore, currentSession } from "@/client/session-marks";
import { readMentorHelp, type MentorHelpCall, type MentorHelp as Help } from "../mentor/help-port";
import { mentorHelpHr as t } from "./mentor-help-messages.hr";

type Props = { assignmentId: string; documentId: string };
type Preview = Extract<Help, { kind: "ready" }>;
type State =
  | { kind: "idle" | "reading" | "none" | "unavailable" | "signedOut" | "changed" | "failed" | "sent" }
  | { kind: "ready" | "sending" | "unknown"; preview: Preview };

export function MentorHelp(props: Props) {
  return <HelpRequest key={JSON.stringify([props.assignmentId, props.documentId])} {...props} />;
}

function HelpRequest({ assignmentId, documentId }: Props) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const busy = useRef(false);
  const session = useRef<SessionWatch | null>(null);
  const description = useId();
  useLayoutEffect(() => () => {
    session.current?.close();
    session.current = null;
  }, []);

  const active = () => session.current !== null && !session.current.ended();
  const review = async () => {
    if (busy.current) return;
    const mark = currentSession(browserMarkStore());
    if (!mark) { setState({ kind: "unavailable" }); return; }
    session.current ??= watchSessionEnd(mark, () => setState({ kind: "signedOut" }));
    if (!active()) return;
    busy.current = true;
    setState({ kind: "reading" });
    // The port rechecks the recipient asynchronously. Stop even between that read and the write.
    const call: MentorHelpCall = (id, input) => {
      if (!active()) throw new Error("Inactive work");
      return createApi()(id, input);
    };
    const result = await readMentorHelp(call, assignmentId, documentId, t.question);
    busy.current = false;
    if (active()) setState(result.kind === "ready" ? { kind: "ready", preview: result } : result);
  };

  const send = async (preview: Preview) => {
    if (busy.current || !active()) return;
    busy.current = true;
    setState({ kind: "sending", preview });
    const kind = await preview.send();
    busy.current = false;
    if (active()) setState(kind === "unknown" ? { kind, preview } : { kind });
  };

  const { kind } = state;
  return <Details summary={t.title} onToggle={event => {
    if (event.currentTarget.open && kind === "idle") void review();
  }}>
    {"preview" in state && <>
      <div id={description}>
        <p>{t.recipient}: <strong><bdi>{state.preview.name}</bdi></strong></p>
        <p>{state.preview.message}</p>
        <p>{t.scope}</p>
      </div>
      <Button tone="secondary" aria-describedby={description} busy={kind === "sending"} onClick={() => void send(state.preview)}>
        {kind === "unknown" ? t.retry : t.send}
      </Button>
    </>}
    <div role="status">{kind !== "idle" && kind !== "ready" && t[kind]}</div>
    {(kind === "changed" || kind === "none" || kind === "unavailable" || kind === "failed") &&
      <Button tone="secondary" onClick={() => void review()}>{t.preview}</Button>}
  </Details>;
}
