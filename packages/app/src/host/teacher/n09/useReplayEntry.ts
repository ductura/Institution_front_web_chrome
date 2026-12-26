"use client";

import { useSyncExternalStore } from "react";
import { commentReturn, replayEntry } from "../../shared/replay-entry/entry";
import { n09Messages as m } from "./messages.hr";

function subscribe(notify: () => void) {
  window.addEventListener("popstate", notify);
  return () => window.removeEventListener("popstate", notify);
}

const getSearch = () => window.location.search;
const emptySearch = () => null;

/** Derive navigation only. Neither the work id nor read permissions come from these parameters. */
export function useReplayEntry(workHref: string, role: "student" | "teacher") {
  const search = useSyncExternalStore<string | null>(subscribe, getSearch, emptySearch);
  const entry = replayEntry(search ?? "", workHref, role);
  // Invalid, repeated or not-yet-hydrated pins cannot open the live record.
  const params = new URLSearchParams(search ?? "");
  const pins = params.getAll("predano");
  if (params.has("recenica") && entry.target?.kind !== "sentence") return { ...entry, submittedRevision: -1, label: m.back.work };
  const submittedRevision = search === null ? -1 : pins.length === 0 ? undefined
    : pins.length === 1 && /^(0|[1-9]\d{0,14})$/.test(pins[0]!) ? Number(pins[0]) : -1;
  return { ...entry, submittedRevision, label: commentReturn(search ?? "") ? m.back.comment : m.back[entry.from] };
}
