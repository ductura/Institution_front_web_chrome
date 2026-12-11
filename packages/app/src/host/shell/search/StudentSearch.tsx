"use client";

import { useCallback, useMemo, useRef, useState } from "react";

import { CommandPalette, RailArt, usePaletteShortcut } from "@ductura/ui";

import { createApi } from "../../../../../../src/client/api";
import { readMyAssignments, type MyAssignmentsRead } from "../../../../../../src/components/student/my-assignments-read.ts";
import { contractInbox, readAnnouncementInbox, readInbox, type InboxItem, type InboxRead, type InboxTransport } from "../notifications/inbox";
import { searchIndex, type SearchData } from "./search-model";
import { searchText } from "./messages.hr";
import styles from "./StudentSearch.module.css";

/** How the search reads; the contract by default, stand-ins in tests. */
export type SearchReads = {
  readonly assignments: () => Promise<MyAssignmentsRead>;
  readonly inbox: InboxTransport;
};

const contractReads = (): SearchReads => ({
  assignments: () => readMyAssignments(createApi() as unknown as Parameters<typeof readMyAssignments>[0]),
  inbox: contractInbox(),
});

type Status = { kind: "idle" | "loading" | "unavailable" } | { kind: "ready"; data: SearchData };

const itemsOf = (read: InboxRead): readonly InboxItem[] => (read.kind === "available" ? read.items : []);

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
    const [assignments, main, announcements] = await Promise.all([
      source.assignments(),
      readInbox(source.inbox).catch((): InboxRead => ({ kind: "unavailable" })),
      readAnnouncementInbox(source.inbox).catch((): InboxRead => ({ kind: "unavailable" })),
    ]);
    busy.current = false;
    if (assignments.kind !== "ready") {
      setStatus({ kind: "unavailable" });
      return;
    }
    const notifications = [...itemsOf(main), ...itemsOf(announcements)]
      .filter((n) => n.archivedAt === null)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    setStatus({ kind: "ready", data: { courses: assignments.courses, notifications } });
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
