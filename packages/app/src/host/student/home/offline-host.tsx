"use client";

// NF-S-OFFLINE-WEB-2: the host started without a network (a closed browser opened again offline) cannot read the
// session, so it never learns the person from the server. Two of the student's pages may still open: the desk
// (Moji zadaci, which then offers only the works opened on this device) and the editor of such a work. They open only
// while the browser reports no network and offlineDevicePerson names this browser's last signed-in person whose
// session the editor recorded is current; anything else keeps the host's screen for a session it cannot read. The
// frame holds no name, institution or picture: nothing of the person that was not on this device already.
// Offline the worker answers every page with the kept app shell (the base page), so the route's own page is not what
// the shell is given: the frame mounts the desk or the editor itself, from chunks warmed while online.
import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import { RouteLoading } from "@ductura/ui";

import { readSession, type SessionRead } from "../../../../../../src/client/api.ts";
import { useOnline } from "../../../../../../src/client/online-status.ts";
import { pagePerson } from "../../../../../../src/client/page-person.ts";
import { browserCookieJar, browserMarkStore } from "../../../../../../src/client/session-marks.ts";
import { noteConfirmedPerson, OPEN_KEY_PREFIX, offlineDevicePerson, type OpenStore } from "../../../../../../src/components/editor/offline-open.ts";
import type { Base } from "../../../bases";
import { resolve, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { EditorSignOutSlot } from "../../editor/save-status/SignOutSlot";
import { StudentOfflineBanner } from "../work/offline-banner";
import { homeText } from "./messages.hr";

const HOME = /^(?:\/fakultet\/([a-z0-9-]{2,32}))?\/student\/moji-zadaci$/;
const WORKSPACE = /^\/student\/radni-prostor\/[^/]+$/;

export type OfflineRoute = { readonly page: Page; readonly workspace: boolean; readonly path: string };

/** A page that could not be loaded without a network (its code was never kept): says so instead of failing. */
function NotKept() {
  return <p role="alert">{homeText.offline.notKept}</p>;
}
const kept = <P,>(load: () => Promise<ComponentType<P>>) => () => load().then((page) => ({ default: page }), () => ({ default: NotKept as ComponentType<P> }));
const loadDesk = () => import("./HomePage").then((m) => m.HomePage);
const loadEditor = () => import("../WorkEditorPage").then((m) => m.WorkEditorPage);
const OfflineDeskPage = lazy(kept(loadDesk));
const OfflineEditorPage = lazy(kept(loadEditor));

/** Whether this browser remembers a work opened here by `person`: only then are the offline pages worth keeping. */
function remembersWork(store: OpenStore | null, person: string | null): boolean {
  if (store === null || person === null) return false;
  try {
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key === null || !key.startsWith(OPEN_KEY_PREFIX)) continue;
      const entry: unknown = JSON.parse(store.getItem(key) ?? "null");
      if (typeof entry === "object" && entry !== null && (entry as { scope?: unknown }).scope === person) return true;
    }
  } catch {
    return false;
  }
  return false;
}

/** The page of a route the host shows without a network (the desk, a work's editor), or null for every other route. */
export function offlineStudentRoute(route: string): OfflineRoute | null {
  const home = HOME.exec(route);
  const workspace = WORKSPACE.test(route);
  if (home === null && !workspace) return null;
  const resolved = resolve(route, "student", ["student"], home?.[1] ?? null);
  return resolved.kind === "page" ? { page: resolved.page, workspace, path: route } : null;
}

/** Whether a student's page may open here without a network: offline, and a person this browser may name. */
export function offlinePersonHere(online: boolean): boolean {
  return offlineDevicePerson(browserMarkStore() as OpenStore | null, browserCookieJar(), online) !== null;
}

/**
 * The offline page the host shows for a session it cannot read, or null for its usual screen. Once shown for a
 * route it stays while the route does, also after the network returns: the editor keeps its page and sends what
 * waits from there. Back online on the desk, the session is read again quietly and a signed-in answer gives the
 * host its usual frame.
 */
export function useOfflineStudentRoute(session: SessionRead | null, route: string, setSession: (next: SessionRead) => void): OfflineRoute | null {
  const online = useOnline();
  // Every answered session read records its person (or that there is none), so a cold start later knows whether the
  // browser's owner is still the last person who signed in here.
  useEffect(() => {
    if (session === null || (session.kind === "unavailable" && session.noRole !== true)) return;
    const store = browserMarkStore() as OpenStore | null;
    const person = session.kind === "signedIn" ? pagePerson() : null;
    noteConfirmedPerson(store, person);
    // Online, a person who opened a work here gets the code of the two offline pages fetched once, so the worker keeps
    // it. Asked after the page's own reads, so a work this very page opens counts too.
    if (person === null) return;
    const timer = setTimeout(() => {
      if (!remembersWork(store, person)) return;
      void loadDesk().catch(() => undefined);
      void loadEditor().catch(() => undefined);
    }, WARM_AFTER_MS);
    return () => clearTimeout(timer);
  }, [session]);
  const candidate = session?.kind === "unavailable" && session.noRole !== true ? offlineStudentRoute(route) : null;
  const [held, setHeld] = useState<string | null>(null);
  const open = candidate !== null && (held === route || (!online && offlinePersonHere(online)));
  useEffect(() => {
    if (open) setHeld(route);
  }, [open, route]);
  const desk = open && candidate?.workspace === false;
  useEffect(() => {
    if (!online || !desk) return;
    let live = true;
    void readSession().then((next) => { if (live && next.kind === "signedIn") setSession(next); });
    return () => { live = false; };
  }, [online, desk, setSession]);
  return open ? candidate : null;
}

/** How long after an online session read the offline pages' code is fetched: after the page's own reads. */
export const WARM_AFTER_MS = 3_000;

/** The host's frame for those pages: the student's role without a name, the polite offline note, the page itself. */
export function OfflineStudentHost({ base, route }: { base: Base; route: OfflineRoute }) {
  const value = { base, page: route.page, role: "student" as const, displayName: null, institution: null, institutionSlug: null, accounts: ["student" as const] };
  const loading = <RouteLoading label={homeText.loading} />;
  if (route.workspace) {
    const assignmentId = decodeURIComponent(route.path.split("/")[3] ?? "");
    // The workspace brings its own <main id="sadrzaj"> and its own offline note (the editor's).
    return <EditorSignOutSlot><HostContext value={value}><Suspense fallback={loading}><OfflineEditorPage assignmentId={assignmentId} /></Suspense></HostContext></EditorSignOutSlot>;
  }
  return (
    <main id="sadrzaj" tabIndex={-1} data-offline-host="">
      <StudentOfflineBanner />
      <HostContext value={value}><Suspense fallback={loading}><OfflineDeskPage /></Suspense></HostContext>
    </main>
  );
}
