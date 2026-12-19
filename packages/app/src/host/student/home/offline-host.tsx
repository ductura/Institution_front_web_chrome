"use client";

// NF-S-OFFLINE-WEB-2: the host started without a network (a closed browser opened again offline) cannot read the
// session, so it never learns the person from the server. Two of the student's pages may still open: the desk
// (Moji zadaci, which then offers only the works opened on this device) and the editor of such a work. They open only
// while the browser reports no network and offlineDevicePerson names this browser's last signed-in person whose
// session the editor recorded is current; anything else keeps the host's screen for a session it cannot read. The
// frame holds no name, institution or picture: nothing of the person that was not on this device already.
import { useEffect, useState, type ReactNode } from "react";

import { readSession, type SessionRead } from "../../../../../../src/client/api.ts";
import { useOnline } from "../../../../../../src/client/online-status.ts";
import { pagePerson } from "../../../../../../src/client/page-person.ts";
import { browserCookieJar, browserMarkStore } from "../../../../../../src/client/session-marks.ts";
import { noteConfirmedPerson, offlineDevicePerson, type OpenStore } from "../../../../../../src/components/editor/offline-open.ts";
import type { Base } from "../../../bases";
import { resolve, type Page } from "../../../routes";
import { HostContext } from "../../context";
import { EditorSignOutSlot } from "../../editor/save-status/SignOutSlot";
import { StudentOfflineBanner } from "../work/offline-banner";

const HOME = /^(?:\/fakultet\/([a-z0-9-]{2,32}))?\/student\/moji-zadaci$/;
const WORKSPACE = /^\/student\/radni-prostor\/[^/]+$/;

export type OfflineRoute = { readonly page: Page; readonly workspace: boolean };

/** The page of a route the host shows without a network (the desk, a work's editor), or null for every other route. */
export function offlineStudentRoute(route: string): OfflineRoute | null {
  const home = HOME.exec(route);
  const workspace = WORKSPACE.test(route);
  if (home === null && !workspace) return null;
  const resolved = resolve(route, "student", ["student"], home?.[1] ?? null);
  return resolved.kind === "page" ? { page: resolved.page, workspace } : null;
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
    noteConfirmedPerson(browserMarkStore() as OpenStore | null, session.kind === "signedIn" ? pagePerson() : null);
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

/** The host's frame for those pages: the student's role without a name, the polite offline note, the page itself. */
export function OfflineStudentHost({ base, route, children }: { base: Base; route: OfflineRoute; children: ReactNode }) {
  const value = { base, page: route.page, role: "student" as const, displayName: null, institution: null, institutionSlug: null, accounts: ["student" as const] };
  // The workspace brings its own <main id="sadrzaj"> and its own offline note (the editor's).
  if (route.workspace) return <EditorSignOutSlot><HostContext value={value}>{children}</HostContext></EditorSignOutSlot>;
  return (
    <main id="sadrzaj" tabIndex={-1} data-offline-host="">
      <StudentOfflineBanner />
      <HostContext value={value}>{children}</HostContext>
    </main>
  );
}
