"use client";

import { TextField } from "@ductura/ui";
import { useMemo, useState } from "react";
import type { ReplaySession } from "@/client/replay";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { dayState, localDay } from "./day-state";
import { storyMessages as t } from "./story.messages.hr";
import css from "./Story.module.css";

export function RecordedDay({ player, sessions, onOpen }: {
  player: Extract<ReplayPlayer, { ok: true }>;
  sessions: readonly ReplaySession[];
  onOpen: (button: HTMLButtonElement, first: number) => void;
}) {
  const [picked, setPicked] = useState<{ record: typeof player; day: string } | null>(null);
  const day = picked?.record === player ? picked.day : "";
  const result = useMemo(() => day ? dayState(player, sessions, day) : null, [player, sessions, day]);
  if (!sessions.length || localDay(sessions[0]!.startedAt) === localDay(sessions.at(-1)!.endedAt)) return null;
  return <div className={css.bar}>
    <TextField type="date" label={t.pickDate} hint={t.byReceipt} value={day}
      min={localDay(sessions[0]!.startedAt)} max={localDay(sessions.at(-1)!.endedAt)}
      onChange={event => setPicked({ record: player, day: event.currentTarget.value })} />
    <p role="status">{day && (result ? t.lastRecorded(result.date, result.earlier) : t.unknownDate)}</p>
    {result && <button type="button" className={css.jump}
      onClick={event => onOpen(event.currentTarget, result.change)}>{t.openRecorded}</button>}
  </div>;
}
