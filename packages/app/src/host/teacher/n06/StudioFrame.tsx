"use client";

import { HIDDEN_TIME } from "@/client/hidden-time";
import { DucturaMark } from "@ductura/ui";
import { useRouter } from "next/navigation";
import { appHref } from "@/components/shell/nav";
import { liveWorkHref } from "@/components/teacher/LiveWorkFrame";
import { useHost } from "../../context";
import { routerPath } from "../../../bases";

import type { LiveTextDocument } from "@/components/teacher/comment-place";
import { ReviewTextProvider } from "../comments/CommentChange";
import { ConsultationsLink } from "../n12/ConsultationsWindow";
import SubmittedOverview from "../../submitted/SubmittedOverview";
import TeacherSubmitted from "../../submitted/teacher/TeacherSubmitted";
import { commentReturn, pinReplay } from "../../shared/replay-entry/entry";
import VersionsDialog from "./VersionsDialog";
import { useReviewTypography } from "./ReviewTypography";
import { AppearanceDialog, PlanDialog } from "./ReviewDialogs";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { SummaryOutcome } from "@/client/process-summary";
import type { RevisionDraft } from "../revision/RevisionSection";
import { useSheetTheme } from "@/components/shell/useSheetTheme";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import type { TextAnchor } from "@/domain/collaboration";
import { useNarrow } from "../work/review/CardTable";
import type { Context } from "../work/review/model";
import type { OutlineEntry } from "./outline-model";
import { handInOf, isSubmitted, type Facts } from "./model";
import { workFrameMessages as t } from "./messages.hr";
import { Icon } from "./StudioIcons";
import { TeacherReadAloud } from "./TeacherReadAloud";
import StudioPaper from "./StudioPaper";
import StudioRail from "./StudioRail";
import SubmittedRail, { type SubmittedTab } from "./SubmittedRail";
import { MentorButton, MentorTools, useMentorTools } from "./MentorTools";
import StudioDialog from "./StudioDialog";
import { PlanContext, usePlanChoices } from "./PlanContext";
import type { StudioSource } from "./studio-sources";
import StudioWorkspace from "./StudioWorkspace";
import type { StudioView } from "./studio-views";
import { studioReturn } from "./StudioReplay";
import { focusGrading, gradingTarget, holdGrading } from "./grading-keys";
import type { N11Version } from "../n11/model";
import MarginMap from "./MarginMap";
import s from "./studio.module.css";

export type StudioSlots = {
  comments?: ReactNode; connection?: ReactNode; changes?: ReactNode;
  reviewDocument?: LiveTextDocument | null;
  readable?: boolean; emptyDraft?: boolean; versions?: readonly N11Version[];
  studioEdition?: number | "live" | null;
  sources?: readonly StudioSource[];
  shownSubmission?: { revision: number; paragraphWords: number };
  placed?: readonly PlacedThread[]; selection?: TextAnchor | null;
  onStudioComment?: (id: string, quote: string, body: string, start?: number) => boolean;
};

type Props = StudioSlots & {
  prepareRevision?: (draft: RevisionDraft) => void;
  documentId: string; facts: Facts; context: Context | null; outline: readonly OutlineEntry[]; summary: SummaryOutcome | null;
  workHref: string; backHref: string; details: ReactNode; banners: ReactNode; aside: ReactNode;
  below: ReactNode; status: ReactNode; timeline: ReactNode; children: ReactNode;
};

type Tool = "voice" | "studio" | "search" | "appearance" | "comments" | "mentor" | "tools" | "changes" | "timeline" | "sources" | "facts" | "criteria" | "grade";
const shortDate = new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb" });

/** The same document and forms stay mounted across all reading modes, including on a phone. */
export default function StudioFrame({ documentId, prepareRevision, facts, context, outline, summary, workHref, backHref, details, banners,
  aside, below, status, timeline, children, reviewDocument, comments, changes, connection, readable, emptyDraft, versions = [], sources, studioEdition = "live", shownSubmission, placed = [], selection, onStudioComment }: Props) {
  const { base } = useHost();
  const root = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const manuscript = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [dialog, setDialog] = useState<"search" | "appearance" | "studio" | "native" | "plan" | "versions" | null>(null);
  const [drawer, setDrawer] = useState<"left" | "right" | null>(null);
  const [showSubmission, setShowSubmission] = useState(() => typeof window !== "undefined" &&
    window.location.hash === "#odabrana-sesija" && new URLSearchParams(window.location.search).has("sesija"));
  const [collapsed, setCollapsed] = useState(false);
  const [host, setHost] = useState(false);
  const [focus, setFocus] = useState(false);
  const [preview, setPreview] = useState(false);
  const [scale, setScale] = useState(100);
  const [tab, setTab] = useState<SubmittedTab>("contents");
  const narrow = useNarrow("(max-width: 1050px)");
  const paper = useSheetTheme();
  const typography = useReviewTypography();
  const submitted = isSubmitted(facts);
  const receipt = submitted ? handInOf(facts) : null;
  const studioAvailable = studioEdition !== null && (readable ||
    (emptyDraft && studioEdition === "live" && facts.state === "nije_predano" && !facts.receipt));
  // The reader can open a live draft while a receipt for an earlier submission still exists.
  const replayRevision = studioEdition === "live" ? undefined : studioEdition ?? receipt?.version;
  const separate = receipt && typeof studioEdition === "number" && studioEdition !== receipt.version;
  const { open, plan, included, toggle, omitCreated } = usePlanChoices(placed);
  const cameBack = useRef(false);
  const [replayParagraph, setReplayParagraph] = useState("");
  useEffect(() => {
    if (cameBack.current || !readable || studioEdition === null) return;
    cameBack.current = true;
    const id = studioReturn(window.location.search, workHref);
    if (id === null) return;
    setReplayParagraph(id);
    setDialog("studio");
  }, [readable, studioEdition, workHref]);
  const close = () => { setReplayParagraph(""); setDialog(null); };
  const rail = useRef<HTMLDivElement>(null);
  const drawerTrigger = useRef<HTMLButtonElement | null>(null);
  const hide = () => setDrawer(null);
  const dismissDrawer = () => {
    hide();
    const trigger = drawerTrigger.current;
    drawerTrigger.current = null;
    requestAnimationFrame(() => {
      if (trigger?.isConnected && !document.querySelector("dialog[open]")) trigger.focus({ preventScroll: true });
    });
  };
  useEffect(() => {
    if (drawer === "left") rail.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [drawer]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setDialog("search");
      } else if (event.key === "Escape") {
        if (drawer) dismissDrawer();
        else { setPreview(false); setFocus(false); }
      } else {
        // NTE-UPU-2: Alt+K the criteria marks, Alt+G the working grade.
        const target = gradingTarget(event);
        if (!target) return;
        event.preventDefault();
        reveal(target);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [drawer, narrow]);

  useEffect(() => {
    if (!narrow) hide();
  }, [narrow]);

  function reveal(tool: Tool, number?: number) {
    hide();
    if (tool === "comments") setTab("comments");
    else if (["mentor", "tools", "sources", "criteria", "grade"].includes(tool)) setTab("tools");
    if (tool === "voice") {
      close();
      requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>("[data-teacher-voice]")?.click());
      return;
    }
    if (tool === "criteria" || tool === "grade") {
      close();
      setFocus(false);
      setPreview(false);
      if (narrow) setDrawer("right");
      requestAnimationFrame(() => { focusGrading(root.current ?? document, tool); holdGrading(root.current ?? document, tool); });
      return;
    }
    if (tool === "studio" && !studioAvailable) return setDialog("native");
    if (tool === "studio" || tool === "appearance" || tool === "search") return setDialog(tool);
    close();
    setFocus(false);
    setPreview(false);
    if (narrow && ["comments", "mentor", "tools", "sources"].includes(tool)) setDrawer("right");
    requestAnimationFrame(() => {
      const area = root.current?.querySelector<HTMLElement>(`[data-tool="${tool}"]`);
      if (!area) return;
      if (tool === "changes") area.querySelector<HTMLButtonElement>(":scope > button")?.click();
      if (tool === "tools") area.querySelector("details")?.setAttribute("open", "");
      const lead = tool === "tools" ? panel.current?.querySelector<HTMLElement>("[data-tool=mentor] > button[aria-haspopup=dialog]") : null;
      (lead ?? area).scrollIntoView({ block: "start" });
      (lead ?? area).focus({ preventScroll: true });
      if (tool === "comments" && number !== undefined) {
        area.querySelector("[data-studio-comments]")?.dispatchEvent(new CustomEvent("studio-thread", { detail: number }));
      }
    });
  }

  useEffect(() => {
    if (!selection || preview || focus) return;
    // The new comment form lives in the rail's comments tab; a selection brings that tab forward.
    setTab("comments");
    if (narrow) setDrawer("right");
    panel.current?.querySelector("form[aria-labelledby]")?.scrollIntoView?.({ block: "nearest" });
  }, [selection, narrow, preview, focus]);

  const restoredThread = useRef(false);
  useEffect(() => {
    if (restoredThread.current || submitted || !readable || studioEdition !== "live") return;
    const note = commentReturn(window.location.search);
    if (!note) return;
    const hit = placed.find(({ thread, range, pending }) =>
      thread.id === note.thread && !pending && range?.nodeId === note.paragraph && thread.anchor?.nodeId === note.paragraph);
    if (!hit) return;
    restoredThread.current = true;
    reveal("comments", hit.thread.number);
  });

  // The "Predani rad" reader sends here for what it does not have: a conversation by its number, or the tools of the review.
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current || !readable) return;
    const params = new URLSearchParams(window.location.search), number = Number(params.get("komentar"));
    if (params.get("alat") === "kriteriji") { sent.current = true; reveal("criteria"); }
    else if (submitted && placed.some(({ thread }) => thread.number === number)) { sent.current = true; reveal("comments", number); }
  });

  const focusComment = useRef(false);
  useEffect(() => {
    if (!focusComment.current || dialog !== null || !selection) return;
    const target = panel.current?.querySelector<HTMLTextAreaElement>('[data-tool="comments"] form[aria-labelledby] textarea');
    if (!target) return;
    focusComment.current = false;
    target.focus();
  }, [dialog, selection]);

  function openComment(id: string, quote: string, body: string, start?: number) {
    if (!onStudioComment?.(id, quote, body, start)) return false;
    close();
    setFocus(false);
    setPreview(false);
    setTab("comments");
    if (narrow) setDrawer("right");
    focusComment.current = true;
    return true;
  }

  const addComment = () => {
    reveal("comments");
    panel.current?.querySelector("[data-studio-comments]")?.dispatchEvent(new CustomEvent("studio-new-comment"));
  };
  const moveComment = (step: number) => {
    const cards = Array.from(panel.current?.querySelectorAll<HTMLElement>("[data-thread-number]") ?? []);
    const index = cards.findIndex((card) => card.dataset.active === "true");
    const next = cards[(Math.max(0, index) + step + cards.length) % cards.length];
    if (next) reveal("comments", Number(next.dataset.threadNumber));
  };
  const zoom = <div className={s.zoom}>
    <button aria-label="Smanji tekst" disabled={scale <= 80} onClick={() => setScale(scale - 10)}><Icon name="minus" size={16} /></button>
    <button aria-label="Vrati na 100 %" onClick={() => setScale(100)}>{scale} %</button>
    <button aria-label="Povećaj tekst" disabled={scale >= 160} onClick={() => setScale(scale + 10)}><Icon name="plus" size={16} /></button>
  </div>;
  const reading = focus || preview;
  const confirmed = readable && receipt && studioEdition === receipt.version && shownSubmission?.revision === receipt.version
    ? receipt : null;
  const mentor = useMentorTools(!preview && !!confirmed && !emptyDraft, documentId);
  // ED-PREDANO-BEZ-KARTICA: a confirmed submission reads as the approved "Predani rad" screen.
  const predano = !!confirmed;
  // It states when the work was handed in, so while the server holds the receipt back (hidden names) the work stays in this frame.
  // The "Predani rad" reader after the prototype; this frame is its "Mentorski prikaz". Opened only by its address until it is approved.
  if (confirmed && facts.receipt && reviewDocument && new URLSearchParams(window.location.search).get("prikaz") === "predano") {
    const beside = (id: string | null) => { const href = liveWorkHref(id); return href === null ? null : appHref(base, href) + "?prikaz=predano"; };
    return <TeacherSubmitted previousHref={beside(facts.previousId)} nextHref={beside(facts.nextId)} key={documentId + ":" + confirmed.version} documentId={documentId} assignmentId={facts.assignmentId} document={reviewDocument}
      receipt={facts.receipt} studentName={facts.studentName} context={context} placed={placed} workHref={workHref} backHref={backHref} />;
  }
  // The views the Studio window offers are the ones this page already links to for this role (same conditions as the links).
  const studioWindowViews: StudioView[] = ["remarks", ...(submitted ? ["diff" as const] : []), ...(predano ? ["receipt" as const] : [])];
  function openStudioView(view: StudioView) {
    if (view === "remarks") reveal("comments");
    // workHref carries the basePath (as a link's href does); router.push adds it itself.
    else if (view === "diff") router.push(routerPath(workHref + "/usporedba"));
    else if (view === "receipt") router.push(routerPath(workHref + "/predaja"));
  }
  const togglePreview = () => { setFocus(false); setPreview(!preview); hide(); };
  const overview = confirmed && <details className={s.submission} open={showSubmission} onToggle={event => setShowSubmission(event.currentTarget.open)}>
    <summary>
      <Icon name="check" size={16} />
      <span>Predani rad V{confirmed.version}</span>
      <span>Sesije i alati</span>
      <Icon name="down" size={15} />
    </summary>
    <SubmittedOverview key={documentId + ":" + confirmed.version} role="teacher" revision={confirmed.version} submittedAt={confirmed.submittedAt}
      sessions={summary?.kind === "ok" ? summary.summary.sessions.items : undefined} replayHref={workHref + "/reprodukcija"}>
      <button type="button" onClick={() => reveal("comments")}>Komentari ({open.length})</button>
      <a href={workHref + "/usporedba"}>Usporedi verzije</a>
      <a href={workHref + "/sazetak"}>Sažetak procesa</a>
      <button type="button" aria-haspopup="dialog" onClick={() => setDialog("plan")}>Plan dorade</button>
      <button type="button" onClick={() => reveal("facts")}>Predaja i dorada</button>
      <button type="button" aria-haspopup="dialog" onClick={() => setDialog("versions")}>Predane verzije</button>
      <ConsultationsLink href={workHref + "/konzultacije"} documentId={documentId}>Zapisnici konzultacija</ConsultationsLink>
    </SubmittedOverview>
  </details>;
  const commentsTool = <div data-tool="comments" tabIndex={-1}><PlanContext.Provider value={{ included, toggle, omitCreated }}>{comments}</PlanContext.Provider></div>;
  const mentorTool = <div data-tool="mentor" tabIndex={-1} className={s.mentor}>{!preview && confirmed && !emptyDraft && <MentorButton open={() => mentor.show("menu")} />}{aside}</div>;
  const sourcesTool = below != null && <div data-tool="sources" tabIndex={-1} className={s.sources}>{below}</div>;
  const toggleReading = () => { close(); setFocus(!reading); setPreview(false); hide(); };
  const focusLabel = reading ? "Izađi iz čitanja" : "Čitaj bez bočnih ploča";
  return (
    <ReviewTextProvider documentId={documentId} doc={reviewDocument} edition={studioEdition}>
    <div ref={root} className={s.frame} data-focus={reading} data-preview={preview} data-host={host} data-collapsed={collapsed} data-drawer={drawer}
      data-layout={predano ? "predano" : undefined}>
      <header className={s.header}>
        <div className={s.identity}>
          <button className={s.mobile} aria-label="Sadržaj i alati" aria-expanded={drawer === (predano ? "right" : "left")} onClick={(event) => {
            drawerTrigger.current = event.currentTarget; setFocus(false); setPreview(false);
            if (predano) setTab("contents");
            setDrawer(predano ? "right" : "left");
          }}><Icon name="menu" /></button>
          <button className={s.brand} aria-label="Ductura, glavna navigacija" aria-expanded={host} onClick={() => setHost(!host)}>
            <DucturaMark /><span>Ductura</span>
          </button>
          {predano && <span className={s.place}>Predani rad</span>}
        </div>
        <nav className={s.tabs} aria-label={t.linksLabel}>
          <button aria-current="page" onClick={() => { hide(); scroll.current?.scrollTo(0, 0); }}><Icon name="file" />{predano ? "Cijeli rad" : "Pregled"}</button>
          {submitted && <a aria-label={t.linkCompare} href={workHref + "/usporedba"}><Icon name="compare" />Usporedba</a>}
          {predano && <a href={workHref + "/predaja"}><Icon name="check" />O predaji</a>}
          <a className={s.playAction} href={pinReplay(workHref + "/reprodukcija", replayRevision)}><Icon name="play" />{t.linkReplay}</a>
        </nav>
        <div className={s.actions}>
          <button className={s.studio} onClick={() => reveal("studio")}><Icon name="studio" />Studio</button>
          {/* The phone header has no room for a sixth control; there the grade is under the tools button. */}
          {submitted && !preview && !narrow && <button className={s.gradeEntry} onClick={() => reveal("grade")}><Icon name="check" />Ocijeni rad</button>}
          <button className={s.preview} aria-label={preview ? "Nastavnički prikaz" : "Prikaz studenta"} aria-pressed={preview}
            onClick={togglePreview}>
            <Icon name="eye" /><span>{preview ? "Nastavnički prikaz" : "Prikaz studenta"}</span>
          </button>
          <button className={s.plan} onClick={() => setDialog("plan")}><Icon name="plan" />Plan <span>dorade</span>
            {plan.length > 0 && <b>{plan.length}</b>}</button>
        </div>
      </header>
      <div className={s.workspace}>
        {!predano && <div ref={rail} className={s.rail}>
          <StudioRail receipt={receipt} versions={versions} studentName={facts.studentName} context={context} outline={outline} workHref={workHref}
            summary={summary} placed={placed} backHref={backHref} onTool={reveal} onClose={hide} search={dialog === "search"}
            closeSearch={close} manuscript={manuscript} />
        </div>}
        <div className={s.stage} inert={narrow && drawer !== null}>
          <div className={s.toolbar}>
            <button className={s.desktop} disabled={reading} aria-label={collapsed ? "Pokaži sadržaj" : "Sakrij sadržaj"}
              onClick={() => setCollapsed(!collapsed)}><Icon name="panel" /></button>
            <button className={s.version} aria-haspopup={receipt ? "dialog" : undefined} onClick={() => receipt ? setDialog("versions") : reveal("facts")}>
              <i />{receipt ? "Verzija " + (separate ? studioEdition : receipt.version) : submitted ? t.submittedAt : facts.state === "ceka" ? "Na čekanju" : t.stampLive}
              {receipt && <small>{separate ? "Potvrda V" + receipt.version : studioEdition === "live" && readable
                ? "Otvoren nacrt" : receipt.submittedAt === null ? HIDDEN_TIME : "Predano " + shortDate.format(new Date(receipt.submittedAt))}</small>}<Icon name="down" size={15} />
            </button>
            <div className={s.spacer} />
            {submitted && <a className={s.prior} aria-label="Usporedi s ranijom verzijom" href={workHref + "/usporedba"}>
              <Icon name="layers" /><span>Usporedi</span>
            </a>}
            <button className={s.mobile} aria-label="Pronađi u radu" onClick={() => reveal("search")}><Icon name="find" /></button>
            {!narrow && zoom}
            {readable && <TeacherReadAloud key={documentId + ":" + studioEdition} manuscript={manuscript} />}
            {!narrow && !preview && <button type="button" className={s.addComment} aria-label="Novi komentar" title="Novi komentar" onClick={addComment}>
              <Icon name="chats" />
            </button>}
            <button aria-label="Izgled lista i sučelja" onClick={() => reveal("appearance")}><Icon name="theme" /></button>
            <button aria-label={focusLabel} title={focusLabel} onClick={toggleReading}>
              <Icon name={reading ? "shrink" : "focus"} />
            </button>
          </div>
          <div className={s.scroll} ref={scroll} role="region" aria-label={t.sheetLabel} tabIndex={0}
            aria-description="Pritisni Enter za odabir teksta." aria-keyshortcuts="Enter" onKeyDown={(event) => {
              if (event.key === "Enter" && event.target === event.currentTarget) {
                manuscript.current?.querySelector<HTMLElement>('[role="textbox"][aria-readonly="true"]')?.focus({ preventScroll: true });
              }
            }}>
            {banners}
            {preview && <p className={s.notice}>Prikaz teksta bez nastavničkih alata. I dalje ste prijavljeni kao nastavnik.</p>}
            {changes && <div hidden={preview} tabIndex={-1} data-tool="changes" className={s.ribbon}>{changes}</div>}
            <div ref={manuscript} {...typography.manuscript}>
              <StudioPaper submitted={!!confirmed} context={context} studentName={facts.studentName} scale={scale} dark={paper === "dark"}>
                {!reading && overview}
                {children}
              </StudioPaper>
            </div>
            <div className={s.info} hidden={preview}>
              <div data-tool="facts" tabIndex={-1}>{connection}{details}{status}</div>
              <div data-tool="timeline" tabIndex={-1}>{timeline}</div>
            </div>
          </div>
          {!reading && <MarginMap scroll={scroll} manuscript={manuscript} placed={placed} onSelect={(n) => reveal("comments", n)} />}
        </div>
        {drawer && narrow && <button className={s.shade} aria-label="Natrag na rad" onClick={dismissDrawer} />}
        <div className={s.panel} ref={panel} data-review-drawer={narrow && drawer === "right" ? "" : undefined} inert={narrow && drawer !== "right" && !(predano && dialog === "search")}>
          {predano && confirmed ? <aside aria-label="Alati pregleda">
            {narrow && <button className={s.close} onClick={dismissDrawer} aria-label="Zatvori ploču"><Icon name="close" /></button>}
            <SubmittedRail receipt={confirmed} versions={versions} outline={outline} placed={placed} open={open.length} manuscript={manuscript}
              summary={summary} workHref={workHref} backHref={backHref} tab={tab} setTab={setTab} onTool={reveal}
              onVersions={() => setDialog("versions")} onPreview={narrow ? undefined : togglePreview} onClose={hide} search={dialog === "search"} closeSearch={close}
              comments={commentsTool} tools={<>{mentorTool}{sourcesTool}</>} />
          </aside> : <>
            <aside aria-label="Alati pregleda">
              {narrow && <button className={s.close} onClick={dismissDrawer} aria-label="Zatvori ploču"><Icon name="close" /></button>}
              {commentsTool}
              {mentorTool}
            </aside>
            {sourcesTool}
          </>}
        </div>
      </div>
      {!reading && <div className={s.dock} onClickCapture={(event) => {
        if (event.target instanceof Element) drawerTrigger.current = event.target.closest("button");
      }}>
        <button aria-label="Prethodni komentar u radu" disabled={!placed.length} onClick={() => moveComment(-1)}><Icon name="up" />Prethodni</button>
        <button aria-label="Sljedeći komentar u radu" disabled={!placed.length} onClick={() => moveComment(1)}><Icon name="down" />Sljedeći</button>
        <button className={s.mobileComment} aria-label="Novi komentar" onClick={addComment}><Icon name="plus" />Komentar</button>
        <button onClick={() => reveal("comments")}><Icon name="chats" />Komentari <b>{open.length}</b></button>
        <button className={s.mobileTools} aria-label="Alati pregleda" onClick={() => reveal("tools")}><Icon name="check" />Alati</button>
      </div>}
      {dialog === "versions" && receipt && <VersionsDialog assignmentId={facts.assignmentId} replayHref={workHref + "/reprodukcija"} key={"versions:" + workHref + ":" + receipt.version}
        edition={studioEdition} currentWords={shownSubmission?.revision === receipt.version ? shownSubmission.paragraphWords : undefined}
        receipt={receipt} versions={versions} close={close} facts={() => reveal("facts")} documentId={documentId} />}
      {confirmed && !emptyDraft && <MentorTools key={documentId} {...mentor} documentId={documentId} facts={facts} title={context?.title} manuscript={manuscript} edition={confirmed.version} hidePanel={hide} />}
      {dialog === "appearance" && <AppearanceDialog typography={typography.controls} close={close} zoom={zoom} reading={reading} toggle={toggleReading} />}
      <PlanDialog placed={placed} key={"plan:" + workHref + ":" + receipt?.version} visible={dialog === "plan"} close={close} manuscript={manuscript}
        chosen={plan} remaining={open.filter(({ thread }) => !included(thread.number))} toggle={toggle}
        follow={(number) => reveal("comments", number)} facts={() => reveal("facts")} submitted={submitted} prepare={prepareRevision} />
      {studioAvailable && <StudioWorkspace workHref={workHref} replayParagraph={replayParagraph} documentId={documentId} assignmentId={facts.assignmentId} key={"studio:" + workHref + ":" + studioEdition} visible={dialog === "studio"}
        wheelEnabled={!!readable && !preview && !selection && !drawer && !dialog} onWheel={() => reveal("studio")}
        manuscript={manuscript} title={context?.title} version={replayRevision} sources={sources} versions={versions}
        selection={selection} outline={outline} paper={paper} onClose={close} onComment={openComment} onTools={() => { setReplayParagraph(""); setDialog("native"); }}
        views={studioWindowViews} onView={openStudioView} />}
      {dialog === "native" && <StudioDialog voice={!!readable} workHref={workHref} submitted={submitted} title={context?.title}
        version={replayRevision} onClose={close} onTool={reveal} />}
    </div>
    </ReviewTextProvider>
  );
}
