"use client";

// NF-S-OFFLINE-WEB-2: what the host shows from a cold start without a network, once offline-desk.ts names
// the person who may write on this device: the desk of the works this device already opened for them, the
// workspace of one such work (mounted from the journal, as ED-OFFLINE-OTVORI does), or an honest note that a
// work never opened here, or a submission, needs the network. Built from @ductura/ui parts only.
import { lazy, Suspense, useEffect, useMemo, useState } from "react";

import { EmptyState, ErrorScreen, ListRow, ListRows, PageFrame, RouteLoading } from "@ductura/ui";

import { notePagePerson } from "../../../../../../src/client/page-person";
import { useOnline } from "../../../../../../src/client/online-status";
import { appHref } from "../../../../../../src/components/shell/nav";

import type { Base } from "../../../bases";
import { resolve } from "../../../routes";
import { HostContext } from "../../context";
import { EditorSignOutSlot } from "../../editor/save-status/SignOutSlot";
import { StudentToasts } from "../toast/StudentToasts";
import { browserStartDeps, offlineDeskWorks, offlineStartFor, type OfflineStart, type OfflineWork, type StartDeps } from "./offline-desk";
import { useHomeWords } from "./words";

const DESK = "/student/moji-zadaci";
const WORKSPACE = /^\/student\/radni-prostor\/[^/]+$/;

// Offline the kept shell carries the base page's server payload, not the workspace route's, so the host mounts the
// workspace's page itself. Its files load apart from the shell's; see warmOfflineWorkspace.
const loadWorkspace = () => import("../WorkEditorPage").then((m) => ({ default: m.WorkEditorPage }));
const OfflineWorkEditor = lazy(loadWorkspace);

/**
 * On a workspace opened online, loads the files the offline workspace needs, so the shell worker keeps them
 * (public/sw.js keeps the build files a page it controls asks for) for a cold start without a network. Every visit
 * loads them again, so a page the worker did not yet control (the first visit) is covered by the next one.
 */
export function warmOfflineWorkspace(): void {
  if (typeof navigator === "undefined" || navigator.onLine === false) return;
  void loadWorkspace().catch(() => undefined);
  // IDN-16: kept with the other files, so the desk can be in English without a network.
  void import("./words.en").catch(() => undefined);
}

/**
 * The offline start for `route` while the session read is `unavailable` (and only then); null keeps the
 * host's own error screen. Read again when the route changes, so a link of the desk opens its work.
 */
export function useOfflineStart(unavailable: boolean, route: string, deps: () => StartDeps = browserStartDeps): OfflineStart | null {
  useEffect(() => {
    if (!unavailable && WORKSPACE.test(route)) warmOfflineWorkspace();
  }, [unavailable, route]);
  return useMemo(() => (unavailable ? offlineStartFor(route, deps()) : null), [unavailable, route, deps]);
}

export function OfflineStartScreen({ start, base, route, onRetry }: {
  start: OfflineStart;
  base: Base;
  route: string;
  /** Reads the session again (the host's `load`). */
  onRetry: () => void;
}) {
  const t = useHomeWords()?.offline;
  if (start.kind === "desk") return <OfflineDesk person={start.person} base={base} onRetry={onRetry} />;
  if (start.kind === "work") return <OfflineWorkspace person={start.person} base={base} route={route} assignmentId={start.assignmentId} />;
  if (t === undefined) return null;
  if (start.kind === "submit") {
    const back = start.openable
      ? { label: t.backToWork, href: appHref(base, `/student/radni-prostor/${encodeURIComponent(start.assignmentId)}`) }
      : { label: t.backToDesk, href: appHref(base, DESK) };
    return <ErrorScreen title={t.submitTitle} body={t.submit} retryLabel={t.retry} homeLabel={back.label} homeHref={back.href} />;
  }
  return <ErrorScreen title={t.unavailableTitle} body={t.unavailable} retryLabel={t.retry} homeLabel={t.backToDesk} homeHref={appHref(base, DESK)} />;
}

/**
 * The workspace of a work this person opened here: the route's page, as the host would mount it for a student,
 * with the person noted for this page so the editor's offline gate (offline-open.ts) opens it.
 */
function OfflineWorkspace({ person, base, route, assignmentId }: { person: string; base: Base; route: string; assignmentId: string }) {
  notePagePerson(person);
  const words = useHomeWords();
  const resolved = resolve(route, "student", ["student"]);
  if (resolved.kind !== "page") return null;
  return (
    <EditorSignOutSlot>
      <StudentToasts>
        <HostContext value={{ base, page: resolved.page, role: "student", displayName: null, institution: null, institutionSlug: null, accounts: ["student"] }}>
          <Suspense fallback={<RouteLoading label={words?.offline.loading ?? ""} />}><OfflineWorkEditor assignmentId={assignmentId} /></Suspense>
        </HostContext>
      </StudentToasts>
    </EditorSignOutSlot>
  );
}

export function OfflineDesk({ person, base, onRetry, deps = browserStartDeps, read = offlineDeskWorks }: {
  person: string;
  base: Base;
  onRetry: () => void;
  deps?: () => StartDeps;
  read?: typeof offlineDeskWorks;
}) {
  const [works, setWorks] = useState<readonly OfflineWork[] | null>(null);
  useEffect(() => {
    let live = true;
    void read(person, deps()).catch((): readonly OfflineWork[] => []).then((found) => { if (live) setWorks(found); });
    return () => { live = false; };
  }, [person, deps, read]);
  // When the network returns, the host reads the session again and shows the desk with the server's data.
  const online = useOnline();
  useEffect(() => {
    if (online) onRetry();
  }, [online, onRetry]);

  const words = useHomeWords();
  if (words === null) return null;
  const t = words.offline;
  return (
    <main id="sadrzaj" tabIndex={-1} className="page">
      <PageFrame title={t.heading} lede={t.lede}>
        {works === null ? <RouteLoading label={t.loading} />
          : works.length === 0 ? <EmptyState text={t.empty} action={<button type="button" className="btn secondary" onClick={onRetry}>{t.retry}</button>} />
          : (
            <>
              <ListRows label={t.listLabel} look="card">
                {works.map((work) => (
                  <ListRow key={work.assignmentId} name={work.title}
                    meta={[work.course, work.dueAt === null ? null : t.due.replace("{date}", words.date(work.dueAt))].filter(Boolean).join(", ")}
                    action={<a className="btn" href={appHref(base, `/student/radni-prostor/${encodeURIComponent(work.assignmentId)}`)}
                      aria-label={t.openName.replace("{title}", work.title)}>{t.open}</a>} />
                ))}
              </ListRows>
              <p className="note">{t.others}</p>
            </>
          )}
        <p className="note" role="status">{t.saved}</p>
      </PageFrame>
    </main>
  );
}
