"use client";

import { StudentMutes, muteQueue } from "./shell/notifications/student-settings";
import { lazy, Suspense, useMemo, useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { RouteLoading, SideShell } from "@ductura/ui";

import { appHref, HOW_IT_WORKS_HREF, homeHref } from "../../../../src/components/shell/nav.ts";
import ErrorScreen from "../../../../src/components/shell/ErrorScreen.ts";
import { accountsOf, goToSignIn, type SessionRead } from "../../../../src/client/api.ts";

import type { Base } from "../bases";
import { barFor, browserRoute, parentOf, placesFor, publicPage, resolve, signedInHome, type Page } from "../routes";
import { navLabel, useLocale } from "../i18n";
import { isBroadScreen, isNarrow, keepsWindowScale, withoutShell } from "./ljuska-po-ekranu";
import { HostContext } from "./context";
import { InstitutionLoading, RailInstitutionMark } from "./InstitutionLoading";
import { institutionLoadingContext } from "./institution-loading";
import { useDocumentTitle } from "./document-title";
import { useFocusAfterNavigation } from "./focus-after-navigation";
import { EditorSignOutSlot } from "./editor/save-status/SignOutSlot";
import { RecoveryOffer } from "./editor/save-status/RecoveryOffer";
import ProblemReportHelp from "./ProblemReportHelp";
import { readShellSession } from "./shell-session";
import { WhileSignedIn } from "./WhileSignedIn";
import SignOut, { SignOutHome } from "./SignOut";


import { StudentToasts } from "./student/toast/StudentToasts";
import { offlineOwnFrame, StudentOfflineBanner } from "./student/work/offline-banner";
import { OfflineStartScreen, useOfflineStart } from "./student/home/OfflineDesk";
import { NoRoleScreen } from "./signin/SignInScreen";
import { isUnconfirmed } from "./signin/unconfirmed";
import ShellNotifications from "./shell/notifications/ShellNotifications";
import { leaveWork } from "./leave-work";
import { StudentSearch as ShellSearch, SearchTrigger } from "./shell/search/StudentSearch";
import { ThemeLock } from "./settings/display/theme-lock";
import { ShellShortcutListHost } from "./shell/shortcuts/ShellShortcutListHost";
import { shellMessagesFor } from "./teacher/shell/messages";
import { forgetAllPins, personKey, pinsKey } from "./shell/pins/pins";
import { PinsProvider, WithPins } from "./shell/pins/PinsContext";
import { statusLabel } from "./settings/profile/ProfileFaceSettings";
import { EditorGlass, StudentBackground } from "./settings/display/StudentBackground";
import { AppearanceButton } from "./settings/display/Appearance";
import { LookHub } from "./settings/display/LookHub";
import { useRememberWorkspace } from "./student/courses/WorksPage.resume";
import { PageFeedback } from "./shell/feedback/PageFeedback";
import { WritingMenu } from "./student/work/WritingMenu";
import { studentPlaces } from "./student/work/writing-places";
import { ReturnContext, ShellReturnScroll, useVisits } from "./shared/return-state";
import { useOwnFace } from "./settings/profile/own-face";
import { guideLink } from "./help/guide";
import { startRedirect } from "./shell/start-page";
import { useStartPage } from "./shell/use-start-page";
import { useSessionEnded } from "./shell/use-session-ended";
import { PageCover } from "./auth/PageCover";
import { useSecondFactorGate } from "./auth/SecondFactorGate";
import { useActiveSpace } from "./shell/active-space/use-active-space";
import { SpaceSwitch } from "./shell/active-space/SpaceSwitch";

/**
 * The pages of the shell (#2028 c.6993786629 §3.3), loaded by the host only off
 * the public pages (DAN-1571): reads the session once, sends a signed-out browser
 * to AAI@EduHr sign-in (D-09), and shows the page of the path for the session's
 * role inside the prototypes' shell (VIZ-0: no top bar, so no breadcrumb; the
 * institution's name moves to the side bar's foot).
 */
export default function SignedInHost({ base, route, navigate, detail, signedOutPage = null, children }: {
  base: Base;
  route: string;
  detail: string | null;
  /** A public page that also has the shell: shown bare, with no sign-in forced, to anyone without a session. */
  signedOutPage?: ReactNode;
  navigate: (to: string, replace?: boolean) => void;
  children: ReactNode;
}) {
  const openSearch = useRef<(() => void) | null>(null);
  const [session, setSession] = useState<SessionRead | null>(null);
  const keepsSignIn = signedOutPage !== null;
  const catalogues = useLocale();
  const { t, app: { host: hostText }, ui, syncFromServer } = catalogues;

  const load = useCallback(() => {
    setSession(null);
    void readShellSession().then(setSession);
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  // Moving between a shelled public page and a signed-in route keeps the session already read; only a route that needs it sends to sign-in.
  useEffect(() => {
    // An ended session takes the pins kept in this browser with it, as a sign-out does.
    if (session?.kind === "signedOut") forgetAllPins();
    if (session?.kind === "signedOut" && !keepsSignIn) goToSignIn(appHref(base, browserRoute(window.location.pathname, base)));
  }, [session, keepsSignIn, base]);

  const signedIn = session?.kind === "signedIn" ? session.session : null;
  // Another tab signed out, or another person signed in there: the shell shows and asks nothing more for this person.
  const ended = useSessionEnded(session);
  // The next page after that belongs to whoever is signed in now, so the session is read again first.
  const endedOn = useRef<string | null>(null);
  useEffect(() => {
    if (!ended) endedOn.current = null;
    else if (endedOn.current === null) endedOn.current = route;
    else if (endedOn.current !== route) load();
  }, [ended, route, load]);
  const visits = useVisits(signedIn);
  const institutionSlug = signedIn?.institutionSlug ?? null;
  // Daniel 3. 12.: the person's own pins, in this browser until the server keeps them.
  const person = signedIn === null ? null : { role: signedIn.role ?? "", institutionSlug, displayName: signedIn.displayName ?? null };
  const pinsStore = person === null ? null : pinsKey(person);
  // The same opaque person keeps the bell's archive apart on a shared computer.
  const owner = person === null ? undefined : personKey(person);
  const accounts = signedIn === null ? [] : accountsOf(signedIn);
  // ARH-B3: the active space (one of the person's roles) leads the navigation and the menu; ROLE_ORDER only picks the default.
  const { space: role, spaces, choose } = useActiveSpace(owner, signedIn?.roles ?? null, route, institutionSlug, accounts);
  const mutes = useMemo(() => role === "student" ? muteQueue() : null, [owner, role]);
  const home = signedInHome(role, institutionSlug);
  const screenRoute = route === home ? homeHref(role) : route;
  // WEB-NUZ-OPERATER: the account kinds too, so the operator (no shell role) reaches its own page.
  const resolved = signedIn === null ? null : resolve(route, role, accounts, institutionSlug);
  // Figma 7. 12.: the operator's pages, and the two it shares with the faculty, carry the operator's bar.
  const bar = barFor(screenRoute, role, accounts);

  // WEB-POSTAVKE-PROFIL: the person's own state and picture, shown at the avatar of the shell.
  const frameRole = role === "student" || role === "teacher" ? role : null;
  const standalone = withoutShell(screenRoute, frameRole);
  const face = useOwnFace(signedIn !== null && !ended && !standalone);
  // IDE-2FA-WEB-LOGIKA: a session that still needs its second factor sees the code (or switching it on) before any page.
  const secondFactor = useSecondFactorGate(owner ?? null, undefined, load);
  useRememberWorkspace(visits, role === "student" && resolved?.kind === "page" && secondFactor.gate === "pass" ? screenRoute : null);

  // The saved interface language (D-70) is read once the person is signed in.
  useEffect(() => {
    if (signedIn !== null) syncFromServer();
  }, [signedIn, syncFromServer]);

  // POST-WEB-ZADANI-PRIKAZI-IZGLED: the plain entry ("/") leads to the person's own page after sign-in once the
  // personal settings answered; a direct link is never replaced (startRedirect).
  const atEntry = signedIn !== null && route === "/" && role !== null;
  const start = useStartPage(atEntry);
  const holdEntry = atEntry && !start.settled;
  const entryTo = atEntry && start.settled ? startRedirect({ route, role, institutionSlug, value: start.value }) : null;
  useEffect(() => {
    if (resolved?.kind === "redirect" && !holdEntry) navigate(entryTo ?? resolved.to, true);
  }, [resolved, navigate, holdEntry, entryTo]);

  // Editor (student workspace) frames keep their own focus; every other screen moves it to its heading.
  useFocusAfterNavigation(session !== null && resolved?.kind === "page" && !standalone ? screenRoute : null);
  useDocumentTitle(resolved?.kind === "page" ? resolved.page : keepsSignIn && signedIn === null ? publicPage(route) : null, role, resolved?.kind === "notFound", ended ? null : detail);
  // NF-S-OFFLINE-WEB-2: from a cold start without a network, the person of this device writes on in the works it already opened.
  const offlineStart = useOfflineStart(session?.kind === "unavailable" && session.noRole !== true && !keepsSignIn, route);

  if (session === null) return route === "/" && !keepsSignIn
    ? <InstitutionLoading context={null} locale={catalogues.locale} />
    : <RouteLoading label={hostText.loading} />;
  if (signedOutPage !== null && session.kind !== "signedIn") return <>{signedOutPage}</>;
  if (session.kind === "signedOut") return <RouteLoading label={hostText.signingIn} />;
  // ARH-B1a: no role yet (403 today, empty roles after ARH-B1b): the code reads the session again once it holds.
  if (session.kind === "unavailable" && isUnconfirmed(session)) return <NoRoleScreen onEnrolled={load} />;
  if (session.kind === "unavailable") {
    if (offlineStart !== null) return <OfflineStartScreen start={offlineStart} base={base} route={route} onRetry={load} />;
    return <ErrorScreen title={hostText.sessionUnavailableTitle} body={hostText.sessionUnavailable} onRetry={load} />;
  }
  if (resolved?.kind === "redirect") {
    const context = institutionLoadingContext(signedIn, resolved.to, home);
    if (context !== null) return <InstitutionLoading context={context} locale={catalogues.locale} />;
  }
  if (resolved === null || resolved.kind === "redirect") return <RouteLoading label={hostText.loading} />;
  if (secondFactor.gate === null) return <RouteLoading label={hostText.loading} />;
  const { gate, shown, checking, recheck } = secondFactor;
  // ARH-W1: every page below stands under the confirmation; another person starts with a page of their own.
  const cover = (body: ReactNode) => <PageCover key={owner} gate={gate} shown={shown} checking={checking} recheck={recheck}><ThemeLock />{body}</PageCover>;
  // A shelled public page ("Kako Ductura radi") stays open to a person without a role.
  if (!keepsSignIn && isUnconfirmed(session)) return cover(<NoRoleScreen onEnrolled={load} />);

  // VIZ-0: the prototypes' shell (SideShell of @ductura/ui): the 64 px rail with
  // the navigation and its foot, no top bar. The links the old top bar and side
  // bar carried stay, in the rail's foot.
  const shell = (current: string | undefined, body: ReactNode, ownMain = false, narrow = false, here: Page | null = null) => {
    // The teacher's work view owns Ctrl/Cmd+K for "Pronađi u radu".
    const ownsSearch = here?.path === "/nastavnik/rad/[id]";
    const shellText = shellMessagesFor(t, role);
    const allPlaces = placesFor(bar, shellText, accounts);
    const places = bar === "student" ? studentPlaces(allPlaces, catalogues.app.pages.conversations) : allPlaces;
    const link = (path: string) => appHref(base, path === homeHref(role) ? home : path);
    // VIZ-MOB-TRAKA-1: the page's name and the way back to its parent, for the one row at 640 px and below.
    const labelOf = (page: Page) => navLabel(page, bar, { ...catalogues, t: shellText });
    const parent = here === null ? null : parentOf(screenRoute, role);
    return (
      <StudentMutes value={mutes}><EditorSignOutSlot>
        {!ended && !ownMain && <PageFeedback />}
        {/* Only the trigger moves between the phone bar and rail. Rotation must keep the query and dialog mounted. */}
        {bar !== null && !ownsSearch && !ended && <ShellSearch searchHandle={openSearch} key={JSON.stringify([bar, owner])} role={bar} navigate={navigate}
            pages={[...places, { href: "/profil", label: catalogues.app.profile.open }]} />}
        {!ended && owner && (ownMain || ownsSearch) && <EditorGlass key={owner} owner={owner} route={screenRoute} role={role ?? "operator"} />}
        {!ended && owner && !ownMain && !ownsSearch && (bar !== null || here !== null) && <StudentBackground accounts={accounts} account key={owner} owner={owner} route={screenRoute} role={bar ?? role ?? "operator"} />}
        <WithPins>{(pins) => (
        <SideShell
          taskDock={!ended && !ownMain && !ownsSearch}
          prepareProfile={prepareProfile}
          profilePanel={here&&!ended&&signedIn?section=>(
            <HostContext value={{base,page:here,role,institution:signedIn.institution??null,institutionSlug,accounts}}>
              <Suspense fallback={<p role="status">{hostText.loading}</p>}>
                <AccountProfile inline={{section,name:signedIn.displayName??null}} />
              </Suspense>
            </HostContext>
          ):undefined}
          lookPanel={launch=><LookHub launch={launch}/>}
          settingsCenter={ended||ownMain||ownsSearch?undefined:"account"}
          railOwner={ended?undefined:owner}
          writing={!ended&&role==="student"&&owner?<WritingMenu key={owner} owner={owner} base={base} workspace={link("/student/nastavi-pisati")} current={current==="/student/nastavi-pisati"}/>:undefined}
          role={role}
          name={t.app.name}
          homeHref={link(homeHref(role))}
          homeLabel={{ student: hostText.homeLabelStudent, teacher: hostText.homeLabelTeacher, admin: hostText.homeLabelAdmin, none: ui.sideShell.home.none }[role ?? "none"]}
          brand={(className, content) => <SignOutHome className={className} label={`${t.app.name}, ${t.shell.signOut}`}>{content}</SignOutHome>}
          sideLabel={shellText.shell.sideNav}
          navLabel={shellText.shell.workNav}
          items={places.map((item) => ({ href: link(item.href), label: item.label, ...(item.group === undefined ? {} : { group: item.group }), ...(item.section === undefined ? {} : { section: item.section }) }))}
          pins={ended ? [] : pins.pins.map((pin) => ({ href: appHref(base, pin.href), label: pin.label }))}
          onPinMove={pins.move}
          onPinRemove={pins.remove}
          current={current === undefined ? undefined : link(current)}
          menuLabel={ui.sideShell.menu}
          railText={ui.sideShell.rail}
          themeLabel={shellText.shell.theme}
          context={ended ? null : signedIn?.institution ?? null}
          contextMark={ended ? null : <RailInstitutionMark slug={role === null ? null : institutionSlug} locale={catalogues.locale} />}
          person={!ended && signedIn?.displayName != null && role !== null ? { name: signedIn.displayName, role: shellText.shell.role[role], photo: face.photo?.url ?? null, status: face.status === null ? null : { tone: face.status, label: statusLabel(face.status) } } : null}
          profile={ended ? null : { href: appHref(base, "/profil"), label: catalogues.app.profile.open }}
          links={[
            { href: link(HOW_IT_WORKS_HREF), label: shellText.shell.howItWorks },
            { href: link("/pristupacnost"), label: shellText.shell.accessibilityStatement },
            // Daniel 3. 12.: "Moja prava" had no way in for any role.
            { href: link("/moja-prava"), label: catalogues.app.pages.myRights },
            // UPUTE-NASTAVNIK-ADMIN: the role's guide, among the help links of the rail's foot.
            ...guideLink(role, link, catalogues.app.pages),
          ]}
          spaceSwitch={<SpaceSwitch spaces={spaces} space={role} names={shellText.shell.role}
            onChoose={(next) => leaveWork(() => { choose(next); navigate(signedInHome(next, institutionSlug)); })} />}
          help={(linkClass, art) => <>{ended||ownMain||ownsSearch?<AppearanceButton className={linkClass}/>:null}<ProblemReportHelp triggerClass={linkClass} art={art} /></>}
          tools={<>{bar !== null && !ownsSearch && <SearchTrigger onOpen={() => openSearch.current?.()} />}<ShellNotifications base={base} owner={owner} role={role} /><ShellShortcutListHost /></>}
          account={(className, art) => <SignOut className={className} art={art} />}
          // After the end these would act for whoever is signed in now ("Odjava" above all), so they go.
          {...(ended ? { brand: undefined, help: undefined, tools: undefined, account: undefined } : {})}
          title={here === null ? null : labelOf(here)}
          back={parent === null ? null : { href: link(parent.path), label: `${ui.sideShell.back}: ${labelOf(parent.page)}` }}
          ownMain={ownMain}
          narrow={narrow}
          broad={isBroadScreen(screenRoute)}
          fixedScale={keepsWindowScale(screenRoute)}
        >
          {!ended && (role === "teacher" || role === "admin") && <Suspense fallback={null}><FirstVisit role={role} /></Suspense>}
          {role === "student" && <StudentOfflineBanner />}
          {role === "student" && <RecoveryOffer base={base} />}
          {role === "student" ? (here ? <WhileSignedIn title={labelOf(here)}><StudentToasts>{body}</StudentToasts></WhileSignedIn> : <StudentToasts>{body}</StudentToasts>)
            : role === "teacher" && here ? <WhileSignedIn title={labelOf(here)}><Suspense fallback={<RouteLoading label={hostText.loading} />}><TeachingDesk path={here.path} label={labelOf(here)}>{body}</TeachingDesk></Suspense></WhileSignedIn> : body}
        </SideShell>
        )}</WithPins>
      </EditorSignOutSlot></StudentMutes>
    );
  };

  if (resolved.kind === "notFound") {
    // Figma 7. 12.: the page that is not found stands alone, without a bar, like the other public pages.
    return cover(<ErrorScreen title={t.errorPage.notFoundTitle} body={t.errorPage.notFoundBody} />);
  }
  if (resolved.kind === "noRole") {
    return cover(shell(undefined, <section className="card"><h1>{t.home.welcome}</h1><p className="note">{hostText.noRole}</p></section>));
  }
  const { page } = resolved;
  // Only a signed-in student's own workspace needs a byline. Keep it in memory.
  const displayName = signedIn?.roles.includes("student") && screenRoute.startsWith("/student/radni-prostor/")
    ? signedIn.displayName?.trim() || null : null;
  // VIZ-CSS: the frame of each screen is the prototype's (ljuska-po-ekranu.ts). VIZ-S3 (S: E-7):
  // the student's workspace has `shell: 'none'`: the page is the whole window, with its own top bar and status bar.
  if (standalone) {
    return cover(
      <EditorSignOutSlot>
        {!ended && owner && <EditorGlass key={owner} owner={owner} route={screenRoute} role={role ?? "operator"} />}
        {role === "student" && offlineOwnFrame(screenRoute) && <StudentOfflineBanner />}
        <RecoveryOffer base={base} />
        <StudentToasts><HostContext value={{ base, page, role, displayName, institution: signedIn?.institution ?? null, institutionSlug, accounts }}>{children}</HostContext></StudentToasts>
      </EditorSignOutSlot>,
    );
  }
  return cover(
    <ReturnContext value={visits}>
      <PinsProvider storeKey={pinsStore}>
        {shell(page.current, <HostContext value={{ base, page, role, displayName, institution: signedIn?.institution ?? null, institutionSlug, accounts }}>{children}</HostContext>, false, isNarrow(screenRoute, frameRole), page)}
      </PinsProvider>
      <ShellReturnScroll key={screenRoute}/>
    </ReturnContext>,
  );
}

// These panels are never rendered by the student editor.
const FirstVisit = lazy(async () => ({ default: (await import("./teacher/first-visit/FirstVisit")).FirstVisit }));
const TeachingDesk = lazy(async () => ({ default: (await import("./teacher/shell/TeachingDesk")).TeachingDesk }));
const loadProfile = () => import("../../app/(host)/profil/ProfileSettings");
const AccountProfile = lazy(async () => ({default:(await loadProfile()).ProfileSettings}));
function prepareProfile() {
  void loadProfile().catch(() => undefined);
}
