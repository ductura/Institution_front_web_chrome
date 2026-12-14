"use client";

import { useSyncExternalStore } from "react";
import { replayEntry } from "./entry";
import { n09Messages as m } from "./messages.hr";

function subscribe(notify: () => void) {
  window.addEventListener("popstate", notify);
  return () => window.removeEventListener("popstate", notify);
}

const getSearch = () => window.location.search;
const emptySearch = () => "";

/** Derive navigation only. Neither the work id nor read permissions come from these parameters. */
export function useReplayEntry(workHref: string, role: "student" | "teacher") {
  const search = useSyncExternalStore(subscribe, getSearch, emptySearch);
  const entry = replayEntry(search, workHref, role);
  return { ...entry, label: m.back[entry.from] };
}
