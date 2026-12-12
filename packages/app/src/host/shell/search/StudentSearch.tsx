"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import { CommandPalette, RailArt, usePaletteShortcut } from "@ductura/ui";

import { createApi } from "../../../../../../src/client/api";
import { readMyAssignments, type MyAssignmentsRead } from "../../../../../../src/components/student/my-assignments-read.ts";
import { contractInbox, readAnnouncementInbox, readInbox, readMentorshipInbox, readQuestionnaireInbox, type InboxItem, type InboxRead, type InboxTransport } from "../notifications/inbox";
import { readStudentHistory, type HistoryCall } from "../../student/submission/history/contract";
import { lastIsWithdrawal } from "../../student/submission/history/model";
import { searchIndex, type SearchData } from "./search-model";
import { searchText } from "./messages.hr";
import styles from "./StudentSearch.module.css";

/** How the search reads; the contract by default, stand-ins in tests. */
export type SearchReads = {
  readonly assignments: () => Promise<MyAssignmentsRead>;
  readonly inbox: InboxTransport;
  /** The submission history, read for recorded submissions to tell a withdrawn one; a stand-in may leave it out. */
  readonly history?: () => HistoryCall;
};

/** As many histories as the bell reads, the newest recorded submissions first. */
const HISTORY_LIMIT = 5;

const contractReads = (): SearchReads => ({
  assignments: () => readMyAssignments(createApi() as unknown as Parameters<typeof readMyAssignments>[0]),
  inbox: contractInbox(),
  history: () => createApi() as unknown as HistoryCall,
});

type Status = { kind: "idle" | "loading" | "unavailable" } | { kind: "ready"; data: SearchData };

const itemsOf = (read: InboxRead): readonly InboxItem[] => (read.kind === "available" ? read.items : []);

/** Tasks whose recorded submission was withdrawn since, as the bell tells them; an unreadable history leaves the line as it is. */
async function withdrawnOf(items: readonly InboxItem[], history: (() => HistoryCall) | undefined): Promise<ReadonlySet<string>> {
  if (history === undefined) return new Set();
  const ids = [...new Set(items.filter((n) => n.kind === "submission_recorded").map((n) => n.targetId))].slice(0, HISTORY_LIMIT);
  const found = await Promise.all(ids.map(async (id) => {
    try {
      const read = await readStudentHistory(history(), id);
      return read.kind === "ready" && lastIsWithdrawal(read.history.events) ? id : null;
    } catch {
      return null;
    }
  }));
  return new Set(found.filter((id): id is string => id !== null));
}

/**
 * The student's search (STU-PRETRAGA): Ctrl+K or the button in the shell opens the palette over
 * their tasks, courses and newest notifications. It reads only on the first open (and again after
 * a failed read), so a page that is never searched costs no call. A notification read that fails
 * leaves tasks and courses searchable; a failed read of the tasks says so and is tried on the next open.
 */
export function StudentSearch({ navigate, reads }: { navigate: (to: string) => void; reads?: SearchReads }) {
  const source = useMemo(() => reads ?? contractReads(), [reads]);
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const busy = useRef(false);

  const load = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setStatus({ kind: "loading" });
    const unavailable = (): InboxRead => ({ kind: "unavailable" });
    const [assignments, ...pages] = await Promise.all([
      source.assignments(),
      readInbox(source.inbox).catch(unavailable),
      readAnnouncementInbox(source.inbox).catch(unavailable),
      readQuestionnaireInbox(source.inbox).catch(unavailable),
      readMentorshipInbox(source.inbox).catch(unavailable),
    ]);
    if (assignments.kind !== "ready") {
      busy.current = false;
      setStatus({ kind: "unavailable" });
      return;
    }
    const notifications = pages.flatMap(itemsOf)
      .filter((n) => n.archivedAt === null)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const withdrawn = await withdrawnOf(notifications, source.history);
    busy.current = false;
    setStatus({ kind: "ready", data: { courses: assignments.courses, notifications, withdrawn } });
  }, [source]);

  const show = useCallback((next: boolean) => {
    setOpen(next);
    if (next && (status.kind === "idle" || status.kind === "unavailable")) void load();
  }, [load, status.kind]);
  usePaletteShortcut(useCallback(() => show(!open), [show, open]));

  const index = useMemo(() => (status.kind === "ready" ? searchIndex(status.data, Date.now()) : null), [status]);
  const emptyText = status.kind === "ready" ? searchText.empty : status.kind === "unavailable" ? searchText.unavailable : searchText.loading;

  return (
    <>
      <button type="button" className={styles.button} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K"
        aria-label={searchText.button} data-rail-label={searchText.button} data-rail-art="search" onClick={() => show(true)}>
        <RailArt name="search" className={styles.art} />
        <span className={styles.label} aria-hidden="true">{searchText.button}</span>
      </button>
      <CommandPalette open={open} commands={index?.commands ?? []} title={searchText.title} inputLabel={searchText.inputLabel}
        placeholder={searchText.placeholder} emptyText={emptyText} onClose={() => setOpen(false)}
        onRun={(id) => {
          const route = index?.routes.get(id);
          if (route !== undefined) navigate(route);
        }} />
    </>
  );
}
