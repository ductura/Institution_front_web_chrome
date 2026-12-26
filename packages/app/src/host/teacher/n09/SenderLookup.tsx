"use client";

import { type ComponentProps, useLayoutEffect, useMemo, useRef, useState } from "react";
import { senderLookup } from "@/client/replay";
import type { ReplaySenders } from "@/client/replay-senders";
import { SenderFilter } from "./SenderFilter";
import { senderFilterMessages as m } from "./sender-filter.messages.hr";

type Props = Pick<ComponentProps<typeof SenderFilter>, "player" | "shownOf" | "onOpen"> & { current: () => boolean };

export function SenderLookup({ current, ...props }: Props) {
  const { player } = props;
  const lookup = useMemo(() => senderLookup(player), [player]);
  const pending = useRef<object | null>(null);
  const [last, setLast] = useState<{ lookup: typeof lookup; result: ReplaySenders | "waiting" | null } | null>(null);
  useLayoutEffect(() => () => { pending.current = null; }, [lookup, current]);
  if (!lookup) return null;
  const result = last?.lookup === lookup ? last.result : undefined;
  if (result === "waiting") return <p role="status">{m.checking}</p>;
  if (result) return <SenderFilter {...props} senders={result} empty={<p role="status">{m.empty}</p>} />;
  const check = async () => {
    if (pending.current || !current()) return;
    const token = {};
    pending.current = token;
    const active = () => token === pending.current && current();
    setLast({ lookup, result: "waiting" });
    const answer = await lookup(active).catch(() => null);
    if (!active()) return;
    pending.current = null;
    setLast({ lookup, result: answer });
  };
  return <>
    <button className="btn secondary" type="button" onClick={check}>{m.check}</button>
    {result === null && <p role="status">{m.unavailable}</p>}
  </>;
}
