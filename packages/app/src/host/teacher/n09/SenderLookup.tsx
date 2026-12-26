"use client";

import { type ComponentProps, useLayoutEffect, useMemo, useRef, useState } from "react";
import { senderLookup } from "@/client/replay";
import { SenderFilter } from "./SenderFilter";
import { senderFilterMessages as m } from "./sender-filter.messages.hr";

type Props = Pick<ComponentProps<typeof SenderFilter>, "player" | "shownOf" | "onOpen"> & { current: () => boolean };

export function SenderLookup({ current, ...props }: Props) {
  const { player } = props;
  const lookup = useMemo(() => senderLookup(player), [player]);
  const pending = useRef<object | null>(null);
  const [last, setLast] = useState<{ lookup: typeof lookup; result: Awaited<ReturnType<NonNullable<typeof lookup>>> | "checking" } | null>(null);
  useLayoutEffect(() => () => { pending.current = null; }, [lookup, current]);
  if (!lookup) return null;
  const result = last?.lookup === lookup ? last.result : undefined;
  const check = async () => {
    if (typeof result === "object") { setLast(null); return; }
    if (pending.current || !current()) return;
    const token = {};
    pending.current = token;
    const active = () => token === pending.current && current();
    setLast({ lookup, result: "checking" });
    const answer = await lookup(active).catch(() => "unavailable" as const);
    if (!active()) return;
    pending.current = null;
    setLast({ lookup, result: answer });
  };
  return <>
    <button className="btn secondary" type="button" onClick={check} aria-disabled={result === "checking"}
      aria-expanded={typeof result === "object"}>{typeof result === "object" ? m.hide : m.check}</button>
    {typeof result === "string" && <p role="status">{m[result]}</p>}
    {typeof result === "object" && <SenderFilter {...props} senders={result} empty={<p role="status">{m.empty}</p>} />}
  </>;
}
