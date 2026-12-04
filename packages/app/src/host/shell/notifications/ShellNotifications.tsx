"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import { NotificationBell, type NotificationEntry } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import { contractInbox, inboxRoute, markInboxRead, readInbox, readQuestionnaireInbox, readUnreadIds, type InboxRead, type InboxTransport } from "./inbox";
import { applyMarked, applyReads, entriesOf, INITIAL, unreadOf, type Deadlines, type NotificationsState } from "./notifications-state";
import { readMyAssignments } from "../../../../../../src/components/student/my-assignments-read.ts";
import { createApi } from "../../../../../../src/client/api";
import { NotificationSettingsForm } from "./NotificationSettingsForm";
import { bellLabels } from "./text";

export const POLL_MS = 60_000;

type Action = { read: InboxRead; questionnaires: InboxRead } | { marked: { id: string; readAt: string } };
const reduce = (state: NotificationsState, action: Action): NotificationsState =>
  "read" in action ? applyReads(state, action.read, action.questionnaires) : applyMarked(state, action.marked.id, action.marked.readAt);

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

  const refresh = useCallback(async () => {
    const [read, questionnaires] = await Promise.all([readInbox(inbox), readQuestionnaireInbox(inbox)]);
    if (alive.current) dispatch({ read, questionnaires });
  }, [inbox]);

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
    const shown = state.items.filter((item) => item.readAt === null).map((item) => item.id);
    void readUnreadIds(inbox).then((found) => {
      const ids = [...new Set([...shown, ...found])];
      return Promise.all(ids.map((id) => markInboxRead(inbox, id).then((mark) => {
        if (mark.kind === "marked" && alive.current) dispatch({ marked: { id, readAt: new Date().toISOString() } });
      })));
    }).then(() => refresh());
  }, [inbox, refresh, state.items]);

  return (
    <NotificationBell
      entries={entriesOf(state, (item) => appHref(base, inboxRoute(item)), deadlines)}
      unread={unreadOf(state)}
      status={state.status}
      labels={bellLabels}
      // What one person archives or puts off stays theirs on a shared computer.
      owner={owner}
      settingsHref={`${appHref(base, "/profil")}#postavke-obavijesti`}
      settings={<NotificationSettingsForm />}
      onOpenEntry={onOpenEntry}
      onMarkRead={onMarkRead}
      onMarkAll={onMarkAll}
    />
  );
}
