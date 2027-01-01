"use client";

import { backgroundPoll, stagingHost } from "@/client/staging-poll";
import { visiblePoll } from "../../shared/visible-poll";

import { muteQueue, StudentMutes } from "./student-settings";
import { useLocale } from "../../../i18n";
import { useContext, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { NotificationBell, type NotificationArchive, type NotificationEntry, type NotificationKind } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import {
  archiveStep, contractInbox, readAnnouncementInbox, readDigestInbox, inboxRoute, markInboxRead, readInbox, readMentorshipInbox, readMessageInbox, readMutedKinds, readQuestionnaireInbox, readRetentionInbox, readGradeInbox, readUnreadIds, readWorkEventInbox, writeMutedKinds,
  type InboxTransport,
} from "./inbox";
import { applyServerRead, begin, confirmRead, settleArchive, settleMute, START, viewOf, type ArchiveFields, type ArchiveModel } from "./archive-model";
import { useRegion } from "../../settings/region/use-region";
import { entriesOf, serverKindOf, teacherKindsOf, UNMUTABLE_KINDS, unreadOf, type Deadlines, type WithdrawnAssignments } from "./notifications-state";
import { readMyAssignments } from "../../../../../../src/components/student/my-assignments-read.ts";
import { createApi } from "../../../../../../src/client/api";
import { readStudentHistory, type HistoryCall } from "../../student/submission/history/contract";
import { lastIsWithdrawal } from "../../student/submission/history/model";
import { NotificationSettingsForm } from "./NotificationSettingsForm";
import { useQuietHours } from "./quiet-hours";
import { bellLabels } from "./text";
import { MESSAGES_PATH } from "../../poruke/path";

export const POLL_MS = 60_000;
/** Longest gap between reads while the inbox does not change (OBAV-POLLING-SKRIVENA-WEB): 1, 2, 4, 5 minutes. */
export const POLL_MAX_MS = 5 * 60_000;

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

// A rollback can restore a notification without a fresh inbox response.
// Defer any dependent read until visible, and drop it if the entry changes.
function whenVisible(read: () => void) {
  if (!stagingHost() || !document.hidden) { read(); return; }
  const stop = () => document.removeEventListener("visibilitychange", resume);
  function resume() {
    if (document.hidden) return;
    stop();
    read();
  }
  document.addEventListener("visibilitychange", resume);
  return stop;
}

/** The same width the styles take for a phone. */
const onPhone = () => typeof window !== "undefined" && window.matchMedia?.("(max-width: 640px)").matches === true;

/** How many of the newest recorded submissions are checked against the history of their assignment. */
const HISTORY_LIMIT = 5;

/**
 * The bell in the shell's account place (WEB-1702, plan M6.6; P-1 of NF-1). It reads
 * the first page of notifications.list.get and of notifications.questionnaires.list.get, again every minute and when the tab
 * becomes visible, so the count changes without a reload. A click on an entry
 * marks it read (notifications.read.post) and the link leads by kind (PD-9).
 */
export default function ShellNotifications(props: { base: Base; transport?: InboxTransport; owner?: string; historyCall?: () => HistoryCall; role?: "student" | "teacher" | "admin" | null }) {
  // Drop both pending reads and displayed data when the signed-in person changes.
  return <OwnerNotifications key={props.owner} {...props} />;
}

function OwnerNotifications({ base, transport, owner, historyCall, role }: Parameters<typeof ShellNotifications>[0]) {
  const inbox = useMemo(() => transport ?? contractInbox(), [transport]);
  const region = useRegion("hr");
  const { locale } = useLocale();
  const { active: hushed } = useQuietHours();
  const alive = useRef(true);
  const [deadlines, setDeadlines] = useState<Deadlines | undefined>(undefined);
  const asked = useRef(false);
  const [withdrawn, setWithdrawn] = useState<WithdrawnAssignments>(new Set());

  // One model (archive-model.ts): confirmed by the server + changes on their way, ordered by a version.
  // It lives outside React so every answer reads the model as it is now, never as of the last render.
  const model = useRef<ArchiveModel>(START);
  const [state, setState] = useState(() => viewOf(START));
  const update = useCallback((step: (m: ArchiveModel) => ArchiveModel) => {
    model.current = step(model.current);
    if (alive.current) setState(viewOf(model.current));
  }, []);
  const tickets = useRef(0);

  // Changes to one line go to the server one after the other, so the last action of the person is the last the server sees.
  const chains = useRef(new Map<string, Promise<unknown>>());
  // Reading and replacing the muted kinds is one chain, so two quick changes (or an undo) never cross each other.
  const student = useContext(StudentMutes);
  const muteChain = useMemo(() => student ?? muteQueue(), [student]);
  useEffect(() => student?.subscribe(kept => {
    update(m => settleMute(m, tickets.current += 1, kept));
  }), [student, update]);

  // True once the teacher's page has been read: only then are the teacher's kinds part of the muted set the bell writes.
  const [teacher, setTeacher] = useState(false);

  // An old inbox response can trigger additional assignment and history
  // reads. Invalidate it on pause, even if it arrives after the next wake.
  const pollVersion = useRef(0);
  const visibleVersion = useRef(0);
  const active = useRef<{ ticket: number; started: number } | null>(null);
  const lastAnswer = useRef<string | undefined>(undefined);
  /** Resolves true when the answer differs from the previous one (the poll backs off while it does not). */
  const refresh = useCallback(async (background = false): Promise<boolean> => {
    // A visible user action still gets its confirmation during idle.
    // Hidden tabs defer both kinds of reads to the next visibility event.
    if (!alive.current || ((stagingHost() || background) && document.hidden)) return false;
    // A poll or visibility event can use the current batch, including a post-write
    // confirmation. Never delay a confirmation or let a stuck batch block the next minute.
    const started = performance.now();
    if (background && active.current && started - active.current.started < POLL_MS) return false;
    const source = background ? pollVersion : visibleVersion;
    const version = source.current;
    const start = { since: model.current.version, ticket: (tickets.current += 1) };
    active.current = { ticket: start.ticket, started };
    const [read, questionnaires, mentorship, muted, work, announcements, retention, digest, messages, grades] = await Promise.all([
      readInbox(inbox), readQuestionnaireInbox(inbox), readMentorshipInbox(inbox), readMutedKinds(inbox), readWorkEventInbox(inbox), readAnnouncementInbox(inbox), readRetentionInbox(inbox), readDigestInbox(inbox),
      readMessageInbox(inbox), readGradeInbox(inbox),
    ]);
    if (active.current?.ticket === start.ticket) active.current = null;
    if (!alive.current || version !== source.current || ((stagingHost() || background) && document.hidden)) return false;
    const answer = JSON.stringify([read, questionnaires, mentorship, muted, work, announcements, retention, digest, messages, grades]);
    const changed = answer !== lastAnswer.current;
    lastAnswer.current = answer;
    if (work.kind === "available" && inbox.listWorkEvents !== undefined) setTeacher(true);
    update((m) => applyServerRead(m, start, read, questionnaires, mentorship, muted, work, announcements, retention, digest, messages, grades));
    return changed;
  }, [inbox, update]);

  useEffect(() => {
    if (typeof window !== "undefined") removeLegacyKeys(() => window.localStorage);
  }, []);

  useEffect(() => {
    alive.current = true;
    const resume = () => { void refresh(true); };
    // Strict Mode may tear down this effect and immediately mount it again.
    const initial = pollVersion.current;
    void Promise.resolve().then(() => { if (initial === pollVersion.current) resume(); });
    const drop = () => {
      active.current = null;
      if (document.hidden) visibleVersion.current++;
      pollVersion.current++;
    };
    // Staging keeps its idle pause. Elsewhere a hidden tab sends nothing, a return reads once at once,
    // and the gap grows while the inbox does not change (shared/visible-poll.ts).
    const stop = stagingHost()
      ? backgroundPoll(resume, POLL_MS, drop)
      : visiblePoll({ read: () => refresh(true), baseMs: POLL_MS, maxMs: POLL_MAX_MS, onHide: drop }).stop;
    return () => {
      alive.current = false;
      active.current = null;
      visibleVersion.current++;
      pollVersion.current++;
      stop();
    };
  }, [refresh]);

  // P-2: a reminder names its assignment when student.assignments.get knows it; asked once, only when a reminder is in the list.
  const wantsDeadlines = state.items.some((item) => item.kind === "deadline_reminder");
  useEffect(() => {
    if (!wantsDeadlines || asked.current || transport !== undefined) return;
    return whenVisible(() => {
      asked.current = true;
      void readMyAssignments(createApi()).then((read) => {
        if (read.kind !== "ready" || !alive.current) return;
        setDeadlines(new Map(read.courses.flatMap((course) => course.assignments.map((a) => [
          a.id.toLowerCase(), { title: a.title, dueAt: typeof a.extendedDueAt === "string" && a.extendedDueAt !== "" ? a.extendedDueAt : a.dueAt },
        ] as const))));
      });
    });
  }, [wantsDeadlines, transport]);

  // A "submission recorded" line is an event; what the student sees follows the latest state of the work, so a withdrawn
  // submission is read from the history (student.submission-history.get) and its line stops saying "recorded".
  const recordedIds = [...new Set(state.items.filter((n) => n.kind === "submission_recorded" && n.archivedAt === null).map((n) => n.targetId))].slice(0, HISTORY_LIMIT);
  const recordedKey = recordedIds.join(",");
  useEffect(() => {
    if (recordedKey === "" || (transport !== undefined && historyCall === undefined)) return;
    let live = true;
    const call = historyCall ?? (() => createApi());
    const cancel = whenVisible(() => {
      void Promise.all(recordedKey.split(",").map(async (id) => {
        const read = await readStudentHistory(call(), id);
        return read.kind === "ready" && lastIsWithdrawal(read.history.events) ? id : null;
      })).then((ids) => {
        if (live && alive.current) setWithdrawn(new Set(ids.filter((id): id is string => id !== null)));
      });
    });
    return () => { live = false; cancel?.(); };
  }, [recordedKey, transport, historyCall]);

  const markRead = useCallback((entry: NotificationEntry, onConfirmed?: () => void) => {
    void markInboxRead(inbox, entry.id).then((mark) => {
      if (!alive.current) return;
      // The contract answers 204: the moment of reading is the browser's until the next read.
      if (mark.kind === "marked") {
        update((m) => confirmRead(m, entry.id, new Date().toISOString()));
        onConfirmed?.();
      } else {
        void refresh();
      }
    });
  }, [inbox, refresh, update]);

  // The contract marks one notification at a time (no "all" route): every unread id of both inboxes, on every page, is marked together, and the list is read again.
  const onMarkAll = useCallback(() => {
    const shown = state.items.filter((item) => item.readAt === null && item.archivedAt === null).map((item) => item.id);
    void readUnreadIds(inbox).then((found) => {
      const ids = [...new Set([...shown, ...found])];
      return Promise.all(ids.map((id) => markInboxRead(inbox, id).then((mark) => {
        if (mark.kind === "marked") update((m) => confirmRead(m, id, new Date().toISOString()));
      })));
    }).then(() => refresh());
  }, [inbox, refresh, update, state.items]);

  // The archive lives on the server (notifications.archive/restore/snooze/muted-kinds); nothing is kept in the browser.
  // A change shows at once; on 204 the lists are read again, on 401/404/422/503 the last confirmed state comes back.
  const change = useCallback((ids: readonly string[], fields: ArchiveFields, step: "archive" | "restore" | "snooze") => {
    const lines = viewOf(model.current).items;
    const known = [...new Set(ids)].filter((id) => lines.find((n) => n.id === id)?.archivable === true);
    if (known.length === 0) return;
    const answered = known.map((id) => {
      const ticket = (tickets.current += 1);
      update((m) => begin(m, ticket, { kind: "archive", id, fields }));
      const after = (chains.current.get(id) ?? Promise.resolve())
        .then(() => archiveStep(inbox, step, id, fields.snoozedUntil ?? undefined))
        .then((result) => result.kind === "done", () => false)
        .then((done) => update((m) => settleArchive(m, ticket, done)));
      chains.current.set(id, after);
      return after;
    });
    // On 204 the lists are read again; a failed step has already left the screen to the last confirmed state.
    void Promise.all(answered).then(() => { if (alive.current) void refresh(); });
  }, [inbox, refresh, update]);

  const archive = useMemo<NotificationArchive>(() => {
    const now = Date.now();
    const snoozed = new Map(state.items.flatMap((n) => {
      const until = n.snoozedUntil === null ? 0 : Date.parse(n.snoozedUntil);
      return until > now ? [[n.id, until] as const] : [];
    }));
    // The server kinds of one bell kind: its own, and for a teacher the teacher's kinds that share it.
    // A kind the server cannot mute (a new message: a conversation is muted on its own) has no server kinds, so it is never muted here.
    const groupOf = (kind: NotificationKind): string[] => (kind === "message" ? [] : [serverKindOf[kind], ...(teacher ? teacherKindsOf[kind] ?? [] : [])]);
    const kinds = Object.keys(serverKindOf) as NotificationKind[];
    return {
      archived: new Set(state.items.filter((n) => n.archivedAt !== null).map((n) => n.id)),
      snoozed,
      muted: new Set(kinds.filter((k) => groupOf(k).every((server) => state.muted.includes(server)))),
      archive: (ids) => change(ids, { archivedAt: new Date().toISOString(), snoozedUntil: null }, "archive"),
      snooze: (ids, until) => change(ids, { archivedAt: null, snoozedUntil: new Date(until).toISOString() }, "snooze"),
      restore: (ids) => change(ids, { archivedAt: null, snoozedUntil: null }, "restore"),
      mute: (kind, muted) => {
        const servers = groupOf(kind);
        if (servers.length === 0) return;
        const mutes = servers.map((server) => {
          const ticket = (tickets.current += 1);
          update((m) => begin(m, ticket, { kind: "mute", server, muted }));
          return ticket;
        });
        // The PUT replaces the whole set, so the set the server keeps is read first, inside the chain; if that fails nothing is replaced.
        const run = async () => {
          const kept = await readMutedKinds(inbox);
          if (kept === null) return null;
          return writeMutedKinds(inbox, muted ? [...new Set([...kept, ...servers])] : kept.filter((k) => !servers.includes(k)));
        };
        void muteChain.run(run).then(
          (kept) => update((m) => mutes.reduce((acc, t) => settleMute(acc, t, kept), m)),
          () => update((m) => mutes.reduce((acc, t) => settleMute(acc, t, null), m)),
        );
      },
    };
  }, [state.items, state.muted, teacher, change, inbox, update, muteChain]);

  return (
    <NotificationBell
      entries={entriesOf(state, (item) => appHref(base, inboxRoute(item, role === "teacher" || role === "admin", onPhone())), deadlines, withdrawn, region,
        role ?? undefined, (route) => appHref(base, route), locale === "en")}
      unread={unreadOf(state)}
      status={state.status}
      labels={bellLabels}
      archive={archive}
      // A second person on the same browser inherits nothing of this visit.
      owner={owner}
      settingsHref={`${appHref(base, "/profil")}#postavke-obavijesti`}
      unmutable={UNMUTABLE_KINDS}
      hushed={hushed}
      // PORUKE-WEB: the conversations are reached from the bell; a new conversation starts there too.
      place={{ href: appHref(base, MESSAGES_PATH), label: bellLabels.messagesPlace ?? "" }}
      settings={<NotificationSettingsForm teacher={teacher && !student ? inbox : undefined} studentInbox={inbox} />}
      onOpenEntry={markRead}
      onMarkRead={markRead}
      onMarkAll={onMarkAll}
    />
  );
}
