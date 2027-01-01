"use client";

import { type Ref, useImperativeHandle, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CommandPalette, RailArt, railIconFor, type Command, type RailIconName } from "@ductura/ui";

import { createApi } from "../../../../../../src/client/api";
import { readMyAssignments, type MyAssignmentsRead } from "../../../../../../src/components/student/my-assignments-read.ts";
import { contractInbox, readAnnouncementInbox, readInbox, readMentorshipInbox, readQuestionnaireInbox, type InboxItem, type InboxRead, type InboxTransport } from "../notifications/inbox";
import { readStudentHistory, type HistoryCall } from "../../student/submission/history/contract";
import { lastIsWithdrawal } from "../../student/submission/history/model";
import { ariaKeyshortcuts } from "../shortcuts/shell-shortcuts";
import { useRegion } from "../../settings/region/use-region";
import { useShellShortcut, useShortcutSettings } from "../shortcuts/use-shortcut-settings";
import { targetRoleItem } from "./role-target";
import type { Stamp } from "../../settings/region/region";
import { searchIndex, type SearchIndex } from "./search-model";
import { searchText } from "./messages.hr";
import styles from "./StudentSearch.module.css";

/** How the search reads; the contract by default, stand-ins in tests. */
export type SearchReads = {
  readonly works?: () => Promise<ReadonlyMap<string, string>>;
  readonly assignments: () => Promise<MyAssignmentsRead>;
  readonly inbox: InboxTransport;
  /** The submission history, read for recorded submissions to tell a withdrawn one; a stand-in may leave it out. */
  readonly history?: () => HistoryCall;
};

/** As many histories as the bell reads, the newest recorded submissions first. */
const HISTORY_LIMIT = 5;

const contractReads = (): SearchReads => ({
  assignments: () => readMyAssignments(createApi()),
  inbox: contractInbox(),
  works: async () => {
    const reply = await createApi()("student.assignment-work.get", { params: undefined, query: undefined, body: undefined });
    return new Map(reply.ok ? reply.body.assignments.map(a => [a.assignmentId, a.workState] as const) : []);
  },
  history: () => (id, input) => createApi()(id, { params: { assignmentId: input.params?.assignmentId ?? "" }, query: undefined, body: undefined }),
});

const ORDER: readonly string[] = Object.values(searchText.sections);
/** The art of a line by the group it stands in. */
const ART: Readonly<Record<string, RailIconName>> = {
  Zadaci: "tasks", Kolegiji: "courses", Radovi: "works", Obavijesti: "bell", Korisnici: "people", Studenti: "people",
  Predaje: "submitted", "Pregled radova": "fast",
};

type Status = { kind: "idle" | "loading" | "unavailable" } | { kind: "ready"; data: SearchIndex };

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

async function readStudent(source: SearchReads, stamp: Stamp): Promise<SearchIndex> {
  const unavailable = (): InboxRead => ({ kind: "unavailable" });
  const [assignments, works, ...pages] = await Promise.all([
    source.assignments(),
    source.works?.().catch(() => undefined),
    readInbox(source.inbox).catch(unavailable),
    readAnnouncementInbox(source.inbox).catch(unavailable),
    readQuestionnaireInbox(source.inbox).catch(unavailable),
    readMentorshipInbox(source.inbox).catch(unavailable),
  ]);
  if (assignments.kind !== "ready") throw new Error("assignments unavailable");
  const notifications = pages.flatMap(itemsOf)
    .filter((n) => n.archivedAt === null)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const withdrawn = await withdrawnOf(notifications, source.history);
  return searchIndex({ courses: assignments.courses, notifications, withdrawn, works }, Date.now(), stamp);
}

type Props = {
  searchHandle?: Ref<() => void>;
  navigate: (to: string) => void;
  pages?: readonly { href: string; label: string; group?: string | undefined }[];
  role?: "teacher" | "admin" | "operator" | "student";
  reads?: SearchReads;
};

export function SearchTrigger({ onOpen }: { onOpen: () => void }) {
  const { settings: shortcutSettings } = useShortcutSettings();
  return (
    <button type="button" className={styles.button} aria-haspopup="dialog" aria-keyshortcuts={ariaKeyshortcuts("palette", shortcutSettings)}
        aria-label={searchText.button} data-rail-label={searchText.button} data-rail-art="search" onClick={event => {
          // A pointer click need not focus a button. Give Dialog the right return target.
          event.currentTarget.focus({ preventScroll: true });
          onOpen();
        }}>
        <RailArt name="search" className={styles.art} />
        <span className={styles.label} aria-hidden="true">{searchText.button}</span>
      </button>
  );
}

/** The shell remounts this palette when the person or role changes. The editor has its own shortcuts. */
export function StudentSearch({ searchHandle, navigate, reads, pages, role = "student" }: Props) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<Status>({ kind: "idle" });
  const busy = useRef(false);
  // The index is read once per opening, so it takes the region as it is then (a later change shows from the next reading).
  const regionNow = useRegion("hr");
  const region = useRef(regionNow);
  region.current = regionNow;
  const show = useCallback((next: boolean) => {
    setOpen(next);
    if (!next) {
      setQuery("");
      setPeople({ kind: "idle" });
    }
    if (!next || busy.current || role === "operator" || (role === "student" && status.kind === "ready")) return;
    busy.current = true;
    setPeople({ kind: "idle" });
    setStatus({ kind: "loading" });
    const data = role === "student"
      ? readStudent(reads ?? contractReads(), region.current)
      : import("./role-items").then(m => m.readRoleItems(role, region.current));
    void data.then(
      result => setStatus({ kind: "ready", data: result }),
      () => setStatus({ kind: "unavailable" }),
    ).finally(() => { busy.current = false; });
  }, [role, reads, status.kind]);
  // POST-WEB-PRECACI-LOGIKA: the shortcut follows the person's settings (off, layout) the moment they are saved.
  useShellShortcut("palette", useCallback(() => show(!open), [show, open]));
  useImperativeHandle(searchHandle, () => () => show(true), [show]);

  // Delay rosters until there is a real query. Read them only once per search.
  const includePeople = open && (role === "teacher" || role === "admin") && query.trim().length >= 2;
  const peopleReady = people.kind === "ready";
  useEffect(() => {
    if (!includePeople || peopleReady || status.kind !== "ready" || (role !== "teacher" && role !== "admin")) return;
    let live = true;
    const timer = setTimeout(() => {
      setPeople({ kind: "loading" });
      void import("./role-items").then(m => m.readPeople(role, status.data, () => live)).then(
        data => { if (live) setPeople({ kind: "ready", data }); },
        () => { if (live) setPeople({ kind: "unavailable" }); },
      );
    }, 180);
    return () => { live = false; clearTimeout(timer); };
  }, [includePeople, peopleReady, role, status]);

  const index = useMemo(() => {
    const source = includePeople && people.kind === "ready" ? people.data : status.kind === "ready" ? status.data : undefined;
    const found: Command[] = [];
    const routes = new Map(source?.routes);
    const extra: { href: string; label: string; group?: string; art?: RailIconName }[] = [
      {href:"/moje-prijave",label:"Moje prijave problema",art:"flag"},
      {href:"/profil#sigurnost-podaci",label:"Sigurnost i podaci",art:"key"},
      {href:"/profil#pomoc-novosti",label:"Pomoć i novosti",art:"help"},
    ];
    if (role==="student") extra.push({href:"/student/moji-materijali",label:"Moji materijali",group:"tools"},{href:"/student/moji-zahtjevi",label:"Moji zahtjevi",group:"tools"});
    if (role==="admin") extra.push({href:"/ustanova/pravila-ai",label:"Pravila umjetne inteligencije",group:"tools",art:"rules"});
    const all: { href: string; label: string; group?: string | undefined; art?: RailIconName }[] = [...pages ?? [], ...extra];
    for (const { href, label, group, art } of all) {
      const id = "page:" + href;
      if (routes.has(id)) continue;
      routes.set(id, href);
      const account = !group && /^\/(profil|moje-prijave)/.test(href) || /[?&]vodic=1/.test(href);
      const section = searchText.sections[account ? "account" : group ? "tools" : "main"];
      found.push({ id, label, group: searchText.pages, section, art: art ?? railIconFor(href) });
    }
    found.sort((a, b) => ORDER.indexOf(a.section!) - ORDER.indexOf(b.section!));
    const lines = (source?.commands ?? []).map(command => {
      const art = ART[command.group];
      const line = art === undefined ? command : { art, ...command };
      // Only a course keeps its note at the end; the rest say under the name where they belong.
      if (line.detail || !line.hint || line.group === searchText.groups.courses) return line;
      const { hint, ...rest } = line;
      return { ...rest, detail: hint };
    });
    return { commands: [...found, ...lines], routes };
  }, [status, pages, includePeople, people, role]);
  const message = status.kind === "unavailable" ? searchText.unavailable
    : status.kind === "loading" ? searchText.loading
    : includePeople && people.kind === "unavailable" ? searchText.peopleUnavailable
    : includePeople && people.kind === "ready" && people.data.incompleteRosters ? searchText.incompleteRosters
    : includePeople && !peopleReady ? searchText.loading : undefined;
  const label = searchText.labels[role];

  return (
    <>
      {!searchHandle && <SearchTrigger onOpen={() => show(true)} />}
      <CommandPalette browse contentClassName={role === "teacher" ? styles.teacherSearch : undefined} open={open} commands={index.commands} rememberRecent={role === "student"} title={searchText.title} inputLabel={label}
        placeholder={searchText.placeholders[role]} emptyText={message ?? searchText.empty} clearQueryLabel={searchText.clearQuery} status={message} onQueryChange={setQuery} onClose={() => show(false)}
        onRun={(id) => {
          const route = index.routes.get(id);
          if (role === "teacher" || role === "admin") targetRoleItem(id);
          if (route !== undefined) navigate(route);
        }} />
    </>
  );
}
