"use client";

import { backgroundPoll, stagingHost } from "@/client/staging-poll";

import { useEffect, useRef, useState } from "react";

import { isStaleAt, type Moment, POLL_MS, type PublicStatus } from "@/lib/status/public-status";

import { onWake, statusLoader } from "./status-loader";
import StatusView, { type StatusPhase } from "./StatusView";

const TICK_MS = 5_000;

const moment = (): Moment => ({ mono: performance.now(), wall: Date.now() });

/**
 * Reads the public status (platform.status.get on /api/v1) every POLL_MS and marks the last answer stale once no
 * new one has come for STALE_AFTER_MS (DAN-429). Age is measured on this
 * page's own clocks (isStaleAt), never against the server's checkedAt. When
 * the page comes back from sleep or the network returns, it asks at once.
 */
export default function StatusBoard() {
  const [status, setStatus] = useState<PublicStatus | null>(null);
  const [failed, setFailed] = useState(false);
  const [lastOk, setLastOk] = useState<Moment | null>(null);
  const [now, setNow] = useState(moment);
  const [mounted, setMounted] = useState(false);
  const load = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    setMounted(true);
    const controller = new AbortController();
    const mounted = statusLoader(controller.signal, {
      ok: (parsed) => {
        setStatus(parsed);
        setLastOk(moment());
        setFailed(false);
      },
      fail: () => setFailed(true),
      settled: () => setNow(moment()),
    });
    load.current = mounted;
    if (!stagingHost() || !document.hidden) void mounted();
    const stopPoll = backgroundPoll(() => void mounted(), POLL_MS);
    const tick = setInterval(() => setNow(moment()), TICK_MS);
    // On staging backgroundPoll already requests fresh data on visibility.
    const stopWake = onWake(window, document, () => {
      if (stagingHost() && document.hidden) return;
      setNow(moment());
      void mounted();
    }, stagingHost() ? () => setNow(moment()) : undefined);
    return () => {
      controller.abort();
      stopWake();
      stopPoll();
      clearInterval(tick);
    };
  }, []);

  const phase: StatusPhase = status
    ? { kind: "filled", status, stale: isStaleAt(lastOk, now) }
    : failed
      ? { kind: "error" }
      : mounted
        ? { kind: "loading" }
        : { kind: "waiting" };
  return <StatusView phase={phase} onRetry={() => void load.current()} />;
}
