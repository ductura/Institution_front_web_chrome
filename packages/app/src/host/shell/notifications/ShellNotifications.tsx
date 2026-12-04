"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { NotificationBell, type NotificationArchive, type NotificationEntry, type NotificationKind } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import {
  archiveStep, contractInbox, inboxRoute, markInboxRead, readInbox, readMentorshipInbox, readMutedKinds, readQuestionnaireInbox, readUnreadIds, writeMutedKinds,
  type InboxRead, type InboxTransport,
} from "./inbox";
import { applyArchive, applyMarked, applyMuted, applyReads, entriesOf, INITIAL, serverKindOf, unreadOf, type Deadlines, type NotificationsState } from "./notifications-state";
import { readMyAssignments } from "../../../../../../src/components/student/my-assignments-read.ts";
import { createApi } from "../../../../../../src/client/api";
import { NotificationSettingsForm } from "./NotificationSettingsForm";
import { bellLabels } from "./text";

export const POLL_MS = 60_000;

/** The browser copies of the archive (hidden lines, muted kinds, snoozed lines) of the time before the server kept it; removed, never read. */
const LEGACY_PREFIX = "ductura.obavijesti.";
export function removeLegacyKeys(open: () => Pick<Storage, "length" | "key" | "removeItem">): void {
  try {
    // Even reading window.localStorage can throw (storage blocked), so it is opened inside the guard.
    const storage = open();
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter((k): k is string => k !== null && k.startsWith(LEGACY_PREFIX));
    for (const key of keys) storage.removeItem(key);
  } catch {
    // A browser without storage has nothing to remove.
  }
}

type Archived = { archivedAt: string | null; snoozedUntil: string | null };
type Action =
  | { read: InboxRead; questionnaires: InboxRead; mentorship: InboxRead }
  | { marked: { id: string; readAt: string } }
  | { archive: { ids: readonly string[]; change: Archived } }
  | { muted: readonly string[] };
const reduce = (state: NotificationsState, action: Action): NotificationsState => {
  if ("read" in action) return applyReads(state, action.read, action.questionnaires, action.mentorship);
  if ("marked" in action) return applyMarked(state, action.marked.id, action.marked.readAt);
  if ("archive" in action) return applyArchive(state, action.archive.ids, action.archive.change);
  return applyMuted(state, action.muted);
};

/**
 * The bell in the shell's account place (WEB-1702, plan M6.6; P-1 of NF-1). It reads
 * the first page of notifications.list.get and of notifications.questionnaires.list.get, again every minute and when the tab
 * becomes visible, so the count changes without a reload. A click on an entry
 * marks it read (notifications.read.post) and the link leads by kind (PD-9).
 */
export default function ShellNotifications({ base, transport, owner }: { base: Base; transport?: InboxTransport; owner?: string }) {
  const inbox = useMemo(() => transport ?? contractInbox(), [transport]);
  const [state, dispatch] = useReducer(reduce, INITIAL);
  const alive = useRef(true);
  const [deadlines, setDeadlines] = useState<Deadlines | undefined>(undefined);
  const asked = useRef(false);

  // Changes to one line go to the server one after the other, so the last action of the person is the last the server sees.
  const chains = useRef(new Map<string, Promise<unknown>>());
  const stateRef = useRef(state);
  stateRef.current = state;
  // Changes of archive fields still waiting for the server, by id: a refresh that lands meanwhile must not overwrite them.
  const pending = useRef(new Map<string, { change: Archived; count: number }>());
  // Reading and replacing the muted kinds is one chain, so two quick changes (or an undo) never cross each other.
  const muteChain = useRef<Promise<unknown>>(Promise.resolve());
  const mutePending = useRef(0);
  const confirmedMuted = useRef<readonly string[]>([]);

  const refresh = useCallback(async () => {
    const [read, questionnaires, mentorship, muted] = await Promise.all([
      readInbox(inbox), readQuestionnaireInbox(inbox), readMentorshipInbox(inbox), readMutedKinds(inbox),
    ]);
    if (!alive.current) return;
    dispatch({ read, questionnaires, mentorship });
    // The changes still waiting for the server stay on top of what this read brought.
    pending.current.forEach(({ change }, id) => dispatch({ archive: { ids: [id], change } }));
    // A failed read of the muted kinds keeps the last confirmed set; so does a read that lands while a change of it is on its way.
    if (muted !== null && mutePending.current === 0) { confirmedMuted.current = muted; dispatch({ muted }); }
  }, [inbox]);

  useEffect(() => {
    if (typeof window !== "undefined") removeLegacyKeys(() => window.localStorage);
  }, []);

  useEffect(() => {
    alive.current = true;
    void refresh();
    const timer = setInterval(() => void refresh(), POLL_MS);
    const onVisible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive.current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  // P-2: a reminder names its assignment when student.assignments.get knows it; asked once, only when a reminder is in the list.
  const wantsDeadlines = state.items.some((item) => item.kind === "deadline_reminder");
  useEffect(() => {
    if (!wantsDeadlines || asked.current || transport !== undefined) return;
    asked.current = true;
    void readMyAssignments(createApi() as unknown as Parameters<typeof readMyAssignments>[0]).then((read) => {
      if (read.kind !== "ready" || !alive.current) return;
      setDeadlines(new Map(read.courses.flatMap((course) => course.assignments.map((a) => [
        a.id.toLowerCase(), { title: a.title, dueAt: typeof a.extendedDueAt === "string" && a.extendedDueAt !== "" ? a.extendedDueAt : a.dueAt },
      ] as const))));
    });
  }, [wantsDeadlines, transport]);

  const onOpenEntry = useCallback((entry: NotificationEntry) => {
    void markInboxRead(inbox, entry.id).then((mark) => {
      // The contract answers 204: the moment of reading is the browser's until the next read.
      if (mark.kind === "marked" && alive.current) dispatch({ marked: { id: entry.id, readAt: new Date().toISOString() } });
      else void refresh();
    });
  }, [inbox, refresh]);

  const onMarkRead = useCallback((entry: NotificationEntry) => onOpenEntry(entry), [onOpenEntry]);

  // The contract marks one notification at a time (no "all" route): every unread id of both inboxes, on every page, is marked together, and the list is read again.
  const onMarkAll = useCallback(() => {
    const shown = state.items.filter((item) => item.readAt === null && item.archivedAt === null).map((item) => item.id);
    void readUnreadIds(inbox).then((found) => {
      const ids = [...new Set([...shown, ...found])];
      return Promise.all(ids.map((id) => markInboxRead(inbox, id).then((mark) => {
        if (mark.kind === "marked" && alive.current) dispatch({ marked: { id, readAt: new Date().toISOString() } });
      })));
    }).then(() => refresh());
  }, [inbox, refresh, state.items]);

  // The archive lives on the server (notifications.archive/restore/snooze/muted-kinds); nothing is kept in the browser.
  // A change shows at once; on 204 the lists are read again, on 401/404/422/503 the last confirmed state comes back.
  const change = useCallback((ids: readonly string[], change: Archived, step: "archive" | "restore" | "snooze") => {
    const before = new Map(stateRef.current.items.filter((n) => ids.includes(n.id)).map((n) => [n.id, { archivedAt: n.archivedAt, snoozedUntil: n.snoozedUntil }] as const));
    const known = ids.filter((id) => before.has(id) && stateRef.current.items.find((n) => n.id === id)?.archivable === true);
    if (known.length === 0) return;
    dispatch({ archive: { ids: known, change } });
    known.forEach((id) => pending.current.set(id, { change, count: (pending.current.get(id)?.count ?? 0) + 1 }));
    void Promise.all(known.map((id) => {
      const after = (chains.current.get(id) ?? Promise.resolve()).then(() => archiveStep(inbox, step, id, change.snoozedUntil ?? undefined));
      chains.current.set(id, after.catch(() => undefined));
      return after;
    })).then((results) => {
      known.forEach((id) => {
        const left = (pending.current.get(id)?.count ?? 1) - 1;
        if (left <= 0) pending.current.delete(id);
        else pending.current.set(id, { change: pending.current.get(id)!.change, count: left });
      });
      if (!alive.current) return;
      results.forEach((result, at) => {
        const id = known[at];
        const prior = id === undefined ? undefined : before.get(id);
        if (result.kind !== "done" && id !== undefined && prior !== undefined && !pending.current.has(id)) dispatch({ archive: { ids: [id], change: prior } });
      });
      void refresh();
    });
  }, [inbox, refresh]);

  const archive = useMemo<NotificationArchive>(() => {
    const now = Date.now();
    const snoozed = new Map(state.items.flatMap((n) => {
      const until = n.snoozedUntil === null ? 0 : Date.parse(n.snoozedUntil);
      return until > now ? [[n.id, until] as const] : [];
    }));
    const kinds = Object.entries(serverKindOf) as [NotificationKind, string][];
    return {
      archived: new Set(state.items.filter((n) => n.archivedAt !== null).map((n) => n.id)),
      snoozed,
      muted: new Set(kinds.filter(([, server]) => state.muted.includes(server)).map(([k]) => k)),
      archive: (ids) => change(ids, { archivedAt: new Date().toISOString(), snoozedUntil: null }, "archive"),
      snooze: (ids, until) => change(ids, { archivedAt: null, snoozedUntil: new Date(until).toISOString() }, "snooze"),
      restore: (ids) => change(ids, { archivedAt: null, snoozedUntil: null }, "restore"),
      mute: (kind, muted) => {
        const server = serverKindOf[kind];
        const shown = stateRef.current.muted;
        dispatch({ muted: muted ? [...new Set([...shown, server])] : shown.filter((k) => k !== server) });
        mutePending.current += 1;
        // The PUT replaces the whole set, so the set the server keeps is read first, inside the chain; if that fails nothing is replaced.
        const run = async () => {
          const kept = await readMutedKinds(inbox);
          if (kept === null) return undefined;
          const next = muted ? [...new Set([...kept, server])] : kept.filter((k) => k !== server);
          return writeMutedKinds(inbox, next);
        };
        muteChain.current = muteChain.current.then(run, run).then((confirmed) => {
          mutePending.current -= 1;
          if (confirmed !== null && confirmed !== undefined) confirmedMuted.current = confirmed;
          // Only the last change of the chain shows its answer; the earlier ones leave the screen to it.
          if (alive.current && mutePending.current === 0) dispatch({ muted: confirmedMuted.current });
        }, () => {
          mutePending.current -= 1;
          if (alive.current && mutePending.current === 0) dispatch({ muted: confirmedMuted.current });
        });
      },
    };
  }, [state.items, state.muted, change, inbox]);

  return (
    <NotificationBell
      entries={entriesOf(state, (item) => appHref(base, inboxRoute(item)), deadlines)}
      unread={unreadOf(state)}
      status={state.status}
      labels={bellLabels}
      archive={archive}
      // A second person on the same browser inherits nothing of this visit.
      owner={owner}
      settingsHref={`${appHref(base, "/profil")}#postavke-obavijesti`}
      settings={<NotificationSettingsForm />}
      onOpenEntry={onOpenEntry}
      onMarkRead={onMarkRead}
      onMarkAll={onMarkAll}
    />
  );
}
