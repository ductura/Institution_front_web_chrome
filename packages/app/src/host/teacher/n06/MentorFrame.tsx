"use client";

/**
 * NAST-1: the teacher's live view laid out as the student package's mentor mode (workspace.js): the top bar with the views
 * "Pregled | Usporedba | Reprodukcija", the toolbar over the paper, the left column (the student, "Sadržaj rada", the other
 * views), our paper with the text of the work in the middle and the right panel with "Komentari | Izvori | Rad". The unchanged
 * EditorShell is the frame; every card and link of the old page is still here (the page passes them in), only their place
 * changed. Nothing here writes, and it does not impose a theme.
 */
import { Button, Dialog } from "@ductura/ui";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import EditorShell from "@/components/editor/layout/EditorShell";
import { SheetThemeSwitch } from "@/components/shell/SheetFrame";
import { editorPanelLayoutsHr } from "@/lib/i18n/messages.hr";
import { followEditorScale } from "../../editor/shell/editor-scale";
import { adoptStyle } from "../../editor/shell/adopted-style";
import { DEFAULT_VIEW, markEditorLook, shellCss } from "../../editor/shell/shell-model";
import prototype from "../../editor/shell/Prototip.module.css";
import "../../editor/shell/prototype-look.css";
import { Mark } from "../../public/landing/Mark";
import {
  IconClose, IconInfo, IconBook, IconCheck, IconChevronRight, IconChevronsUpDown, IconClipboard, IconCloud, IconComment, IconCompare, IconDoc, IconDown, IconFullscreen, IconHelp, IconMinus, IconMore, IconNote, IconPlus, IconRules,
  IconBars, IconPlay, IconSearch, IconSidebarLeft, IconSidebarRight, IconSpeaker, IconUp, IconVersions, IconView,
} from "./mentor-icons";
import type { Link } from "./model";
import { workFrameMessages as text } from "./messages.hr";
import type { Chapter } from "./outline-model";
import { go } from "./WorkOutline";
import styles from "./mentor.module.css";
import { WorkMapList, WorkMapRail, type WorkMark } from "./WorkMap";

/** The package look (`prototype-look.css`) for a page that has no ShellView: the same marks the student's shell sets. */
function useMentorLook(): void {
  const css = `${shellCss(DEFAULT_VIEW)}\n${PACKAGE_WIDTHS}`;
  useLayoutEffect(() => adoptStyle(css).remove, [css]);
  useEffect(() => {
    const clearEditorLook = markEditorLook(document.documentElement);
    const stopScale = followEditorScale();
    const shellClass = prototype.proto;
    if (shellClass) document.body.classList.add(shellClass);
    return () => {
      if (shellClass) document.body.classList.remove(shellClass);
      stopScale();
      clearEditorLook();
    };
  }, []);
}

export type ThreadFilter = "open" | "resolved" | "all";
export type ThreadStats = {
  readonly open: number; readonly resolved: number; readonly filter: ThreadFilter;
  readonly onFilter: (filter: ThreadFilter) => void; readonly onNew: () => void;
};
type Tab = "comments" | "sources" | "work";
type Note = "notes" | "instructions" | "rules" | "student" | "display" | "search" | "map";
type Item = { link: Link; href: string };

const HINT_KEY = "ductura.mentor-hint";
const ZOOMS = [80, 90, 100, 110, 125, 150] as const;
/** The next zoom value of the ladder up or down from `from`. */
/** The student package's drawer widths: the outline moves into a drawer at 1200 px and the panel at 920 px. */
const PACKAGE_BREAKPOINTS = { rail: 1200, panel: 920 } as const;
/** The package's column widths at 1440 px (outline 264, right panel 360), applied only while this view is mounted; later rules win over the shell's defaults. */
const PACKAGE_WIDTHS = [
  `@media (min-width: ${PACKAGE_BREAKPOINTS.rail + 1}px) { [style*="--rail-w"] { --rail-w: 264px !important; } }`,
  `@media (min-width: ${PACKAGE_BREAKPOINTS.panel + 1}px) { [style*="--panel-w"] { --panel-w: 360px !important; } }`,
].join("\n");

/** Opens the shell's drawer (the narrow-screen button that has this label), unless it is already open or the side is not a drawer. */
function openDrawer(label: string): void {
  const buttons = [...document.querySelectorAll<HTMLButtonElement>("button[aria-expanded]")];
  const opener = buttons.find((b) => b.getAttribute("aria-label") === label);
  if (opener !== undefined && opener.getAttribute("aria-expanded") === "false") opener.click();
}

function stepZoom(from: number, by: 1 | -1): number {
  const at = by > 0 ? ZOOMS.find((z) => z > from) : [...ZOOMS].reverse().find((z) => z < from);
  return at ?? from;
}

/** The numbers on the paper's right edge: one per run of comment marks, beside the line it starts on. */
type MarkBadge = { top: number; n: string; kind: string; selected: boolean; quote: string };
const squash = (s: string | null | undefined): string => (s ?? "").replace(/\s+/g, " ").trim();

function MarkNumbers({ paper, cards, onMarks }: {
  paper: React.RefObject<HTMLDivElement | null>; cards: React.RefObject<HTMLDivElement | null>;
  /** NAST-2: the marks and the paper's height, for the work map; the card's own quote is the text of each. */
  onMarks?: (marks: readonly WorkMark[], height: number, go: (n: string) => void) => void;
}) {
  const [badges, setBadges] = useState<readonly MarkBadge[]>([]);
  const measure = useCallback(() => {
    const root = paper.current;
    if (root === null) return;
    const box = root.getBoundingClientRect();
    const zoom = box.width > 0 && root.offsetWidth > 0 ? box.width / root.offsetWidth : 1;
    // The cards say which kind and number each marked passage has: matched by the quoted text, so the marks stay the shared component's.
    const known = [...(cards.current?.querySelectorAll("article") ?? [])].map((card) => ({
      quote: squash(card.querySelector("[data-quote]")?.textContent), kind: card.getAttribute("data-kind") ?? "",
      n: squash(card.querySelector("header > span")?.textContent), selected: card.getAttribute("data-selected") === "true",
    }));
    const found: MarkBadge[] = [];
    let first: Element | null = null;
    let run: Element[] = [];
    const close = () => {
      if (first === null) return;
      const words = squash(run.map((m) => m.textContent).join(""));
      const card = known.find((k) => k.quote !== "" && (k.quote === words || words.includes(k.quote) || k.quote.includes(words)));
      const kind = card?.kind ?? "";
      const selected = card?.selected ?? false;
      run.forEach((m) => {
        if (m.getAttribute("data-kind") !== kind) { if (kind === "") m.removeAttribute("data-kind"); else m.setAttribute("data-kind", kind); }
        const flag = selected ? "true" : "false";
        if (m.getAttribute("data-selected") !== flag) m.setAttribute("data-selected", flag);
      });
      found.push({ top: (first.getBoundingClientRect().top - box.top) / zoom, n: card?.n || String(found.length + 1), kind, selected, quote: card?.quote || words });
      first = null; run = [];
    };
    root.querySelectorAll("mark").forEach((mark) => {
      const before = mark.previousElementSibling;
      if (before === null || before.tagName !== "MARK") close();
      if (first === null) first = mark;
      run.push(mark);
    });
    close();
    setBadges((now) => (now.length === found.length && now.every((b, i) => Math.abs(b.top - found[i]!.top) < 1 && b.n === found[i]!.n && b.kind === found[i]!.kind && b.selected === found[i]!.selected) ? now : found));
  }, [paper, cards]);
  useEffect(() => {
    const root = paper.current;
    if (root === null) return;
    measure();
    const watch = new MutationObserver(measure);
    watch.observe(root, { subtree: true, childList: true, characterData: true });
    const list = cards.current;
    const watchCards = new MutationObserver(measure);
    if (list !== null) watchCards.observe(list, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["data-selected", "data-kind"] });
    window.addEventListener("resize", measure);
    return () => { watch.disconnect(); watchCards.disconnect(); window.removeEventListener("resize", measure); };
  }, [paper, cards, measure]);
  const choose = (n: string) => {
    const card = [...(cards.current?.querySelectorAll("article") ?? [])].find((c) => squash(c.querySelector("header > span")?.textContent) === n);
    const quote = card?.querySelector<HTMLElement>("[data-quote]");
    if (quote instanceof HTMLButtonElement) quote.click();
    else card?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "nearest" });
  };
  const goRef = useRef(choose);
  goRef.current = choose;
  useEffect(() => {
    onMarks?.(badges.map((b) => ({ n: b.n, kind: b.kind, top: b.top, quote: b.quote })), paper.current?.offsetHeight ?? 0, (n) => goRef.current(n));
  }, [badges, onMarks, paper]);
  if (badges.length === 0) return null;
  return (
    <ol className={styles.markNumbers} aria-label={text.markers}>
      {badges.map((b, i) => (
        <li key={i} style={{ top: b.top }}>
          <button type="button" data-kind={b.kind || undefined} data-selected={b.selected} aria-label={text.markerOpen(b.n)} onClick={() => choose(b.n)}>{b.n}</button>
        </li>
      ))}
    </ol>
  );
}

/** The title block drawn inside the white paper (LiveText's `heading`): kicker with the state, the title and the author. */
export function PaperHeading({ title, stamp, stampTone, studentName }: { title: string; stamp: string; stampTone: "live" | "ok"; studentName: string }) {
  return (
    <header className={styles.titleBlock}>
      <p className={styles.kicker} data-s={stampTone}><IconCheck />{stamp}</p>
      <h1>{title}</h1>
      {studentName !== "" && <p className={styles.byline}>{studentName}</p>}
    </header>
  );
}

export default function MentorFrame({
  backHref, backLabel, title, stamp, studentName, views, rows, chapters, unplaced, revision, threads, version, versionHref,
  work, comments, sources, sheet, words = null, dialog, connection = null, lastView = null, extraLinks = null, sessions = null,
}: {
  /** The connection state (top bar, shown as the saving state), the last-view lines, the further links and the session count (the "..." menu of the toolbar). */
  connection?: { ok: boolean; label: string } | null; lastView?: ReactNode; extraLinks?: ReactNode; sessions?: number | null;
  backHref: string; backLabel: string; title: string; stamp: string;
  studentName: string;
  /** All the links of the work (replay, comparison, summary, ...), with their addresses; the frame places them. */
  views: readonly Item[];
  rows: readonly Item[];
  chapters: readonly Chapter[]; unplaced: number;
  /** The revision section: the counter of "Plan dorade", its banner (state, withdraw, accept) and the ask button. */
  revision: { count: number; banner: ReactNode; action: ReactNode };
  threads: ThreadStats | null;
  /** The submitted version the text shows (null while the work is being written) and where the sent versions are listed. */
  version: number | null; versionHref: string | null;
  /** The "Rad" card of the right panel: the state, the facts, the banners, the process and the rest of the cards. */
  work: ReactNode;
  /** The paper (its title block is drawn inside it, see PaperHeading) and the word count of the status bar. */
  comments: ReactNode; sources: ReactNode; sheet: ReactNode; words?: number | null; dialog: ReactNode;
}) {
  useMentorLook();
  const [tab, setTab] = useState<Tab>("comments");
  const [note, setNote] = useState<Note | null>(null);
  const [zoom, setZoom] = useState<number>(100);
  const [side, setSide] = useState(true);
  const [panel, setPanel] = useState(true);
  const [reading, setReading] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [cursor, setCursor] = useState(-1);
  const paper = useRef<HTMLDivElement>(null);
  const comment = useRef<HTMLDivElement>(null);
  const [menu, setMenu] = useState<"card" | "tools" | null>(null);
  // The floating hint over the paper: shown once per browser session, until it is closed.
  const [map, setMap] = useState<{ marks: readonly WorkMark[]; height: number; go: (n: string) => void }>({ marks: [], height: 0, go: () => undefined });
  const onMarks = useCallback((marks: readonly WorkMark[], height: number, go: (n: string) => void) => setMap({ marks, height, go }), []);
  const [hint, setHint] = useState(() => {
    try { return window.sessionStorage.getItem(HINT_KEY) === null; } catch { return true; }
  });
  const closeHint = () => {
    setHint(false);
    try { window.sessionStorage.setItem(HINT_KEY, "1"); } catch { /* the hint then returns next time; harmless */ }
  };
  useEffect(() => {
    if (menu === null) return;
    const away = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || event.target.closest("[data-menu]") === null) setMenu(null);
    };
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") setMenu(null); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", key); };
  }, [menu]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setNote("search"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => () => { if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); }, []);

  const item = (key: string): Item | undefined => [...views, ...rows].find((i) => i.link.key === key);
  const submission = item("submission");
  const compare = item("compare");
  const replay = item("replay");
  const others = ["summary", "interview", "consultations"].map(item).filter((i): i is Item => i !== undefined);
  const speech = typeof speechSynthesis !== "undefined";
  const read = () => {
    if (!speech) return;
    if (reading) { speechSynthesis.cancel(); setReading(false); return; }
    const words = paper.current?.querySelector('[role="region"]')?.textContent ?? "";
    if (words.trim() === "") return;
    const utterance = new SpeechSynthesisUtterance(words);
    utterance.lang = "hr-HR";
    utterance.onend = () => setReading(false);
    speechSynthesis.speak(utterance);
    setReading(true);
  };
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.();
  };
  const showPlan = () => {
    setTab("comments");
    setPanel(true);
    setPlanOpen(true);
    requestAnimationFrame(() => document.getElementById("plan-dorade")?.scrollIntoView({ block: "start" }));
  };
  const step = (by: number) => {
    const cards = [...(comment.current?.querySelectorAll("article") ?? [])];
    if (cards.length === 0) return;
    const next = Math.min(Math.max((cursor < 0 && by < 0 ? cards.length : cursor) + by, 0), cards.length - 1);
    setCursor(next);
    cards[next]?.scrollIntoView({ block: "nearest" });
    cards[next]?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
  };

  const search = query.trim().toLowerCase();
  const found = useMemo(() => {
    const all: { key: string; label: string; href?: string; chapter?: string }[] = [
      ...chapters.map((c) => ({ key: `c:${c.id}`, label: `${c.number} ${c.text}`, chapter: c.id })),
      ...[...views, ...rows].map((i) => ({ key: i.link.key, label: i.link.label, href: i.href })),
    ];
    return all.filter((a) => search === "" || a.label.toLowerCase().includes(search));
  }, [chapters, views, rows, search]);

  const total = threads === null ? 0 : threads.open + threads.resolved;
  const filters: readonly { value: ThreadFilter; label: string; count: number }[] = threads === null ? [] : [
    { value: "open", label: text.filterOpen, count: threads.open },
    { value: "resolved", label: text.filterResolved, count: threads.resolved },
    { value: "all", label: text.filterAll, count: total },
  ];
  const tabs: readonly { id: Tab; label: string; icon: ReactNode }[] = [
    { id: "comments", label: text.tabComments, icon: <IconComment /> },
    { id: "sources", label: text.tabSources, icon: <IconBook /> },
    { id: "work", label: text.tabWork, icon: <IconDoc /> },
  ];
  const noteTitle: Record<Note, string> = {
    notes: text.mentorNotes, instructions: text.instructions, rules: text.taskRules, student: text.student, display: text.display, search: text.findTool, map: text.mapTitle,
  };

  return (
    <>
      <EditorShell breakpoints={PACKAGE_BREAKPOINTS} railLabel={text.outline} panelLabel={text.panelLabel} closeLabel={editorPanelLayoutsHr.close}
        header={
          <div className={styles.header}>
            <a className={styles.logo} href={backHref} aria-label={backLabel}><Mark className={styles.mark} /><span className={styles.brand} aria-hidden="true">{text.brand}</span><span className={styles.hidden}>{backLabel}</span></a>
            <nav className={styles.views} aria-label={text.linksLabel}>
              <span className={styles.view} aria-current="page"><IconDoc />{text.viewReview}</span>
              {compare !== undefined && <a className={styles.view} href={compare.href}><IconCompare />{text.viewCompare}</a>}
              {replay !== undefined && <a className={styles.view} href={replay.href}><IconPlay />{text.viewReplay}</a>}
            </nav>
            <div className={styles.headEnd}>
              {connection !== null && (
                <span className={styles.connection} role="status" data-ok={connection.ok} title={connection.label} aria-label={connection.ok ? `${text.saved}: ${connection.label}` : connection.label}>
                  <IconCloud /><span className={styles.connectionText}>{connection.ok ? text.saved : connection.label}</span>
                </span>
              )}
              <button type="button" className={styles.chip} onClick={() => setNote("student")}><IconView /><span className={styles.chipText}>{text.student}</span></button>
              <button type="button" className={styles.plan} onClick={showPlan}><IconClipboard />{text.planTitle}<b>{revision.count}</b></button>
            </div>
          </div>
        }
        tools={
          <div className={styles.tools} aria-label={text.toolsLabel}>
            <button type="button" className={styles.tool} aria-label={text.sidePanel} aria-pressed={side} onClick={() => setSide((v) => !v)}><IconSidebarLeft /></button>
            {versionHref !== null
              ? <a className={styles.version} href={versionHref} aria-label={text.version}><IconVersions />{version === null ? text.versionCurrent : text.versionSent(version)}<IconDown /></a>
              : <span className={styles.version}><IconVersions />{version === null ? text.versionCurrent : text.versionSent(version)}<IconDown /></span>}
            <span className={styles.zoomBox} role="group" aria-label={text.zoom}>
              <button type="button" className={styles.tool} aria-label={text.zoomOut} disabled={zoom <= ZOOMS[0]} onClick={() => setZoom(stepZoom(zoom, -1))}><IconMinus /></button>
              <output className={styles.zoomValue}>{text.zoomValue(zoom)}</output>
              <button type="button" className={styles.tool} aria-label={text.zoomIn} disabled={zoom >= ZOOMS[ZOOMS.length - 1]!} onClick={() => setZoom(stepZoom(zoom, 1))}><IconPlus /></button>
            </span>
            <button type="button" className={styles.tool} aria-label={reading ? text.readStop : text.readAloud} aria-pressed={reading} disabled={!speech} onClick={read}><IconSpeaker /></button>
            <button type="button" className={styles.toolText} disabled={threads === null} onClick={() => { setTab("comments"); setPanel(true); threads?.onNew(); }}>
              <IconComment />{text.newComment}</button>
            <span className={styles.grow} />
            <span className={styles.menuHost} data-menu>
              <button type="button" className={styles.tool} aria-label={text.moreTools} aria-haspopup="true" aria-expanded={menu === "tools"}
                onClick={() => setMenu((m) => (m === "tools" ? null : "tools"))}><IconMore /></button>
              {menu === "tools" && (
                <div className={styles.menu} role="group" aria-label={text.moreTools}>
                  <SheetThemeSwitch />
                  <p className={styles.menuNote}>{text.readOnly}</p>
                  {unplaced > 0 && threads !== null && <p className={styles.menuNote}>{text.unplacedLine(unplaced)}</p>}
                  {sessions !== null && <p className={styles.menuNote}>{text.sessionsLine(sessions)}</p>}
                  {lastView}
                  {extraLinks}
                  <button type="button" className={styles.menuItem} onClick={() => { setMenu(null); setNote("map"); }}><IconBars />{text.mapTitle}</button>
                  <button type="button" className={styles.menuItem} onClick={() => { setMenu(null); setNote("display"); }}><IconView />{text.display}</button>
                </div>
              )}
            </span>
            <button type="button" className={styles.tool} aria-label={text.fullscreen} onClick={fullscreen}><IconFullscreen /></button>
            <button type="button" className={styles.tool} aria-label={text.rightPanel} aria-pressed={panel} onClick={() => setPanel((v) => !v)}><IconSidebarRight /></button>
          </div>
        }
        rail={!side ? null :
          <div className={styles.rail}>
            <div className={styles.cardHost} data-menu>
              <div className={styles.studentCard}>
                <span className={styles.avatar} aria-hidden="true">{(studentName.trim()[0] ?? "S").toUpperCase()}</span>
                <span className={styles.cardName}><b>{studentName}</b><small>{text.studentKind}</small></span>
                <button type="button" className={styles.tool} aria-label={text.moreAbout} aria-haspopup="true" aria-expanded={menu === "card"}
                  onClick={() => setMenu((m) => (m === "card" ? null : "card"))}><IconChevronsUpDown /></button>
              </div>
              {menu === "card" && others.length > 0 && (
                <ul className={styles.menu} aria-label={text.moreViews}>
                  {others.map(({ link, href }) => <li key={link.key}><a href={href}>{link.label}</a></li>)}
                </ul>
              )}
            </div>
            <nav className={styles.chapters} aria-label={text.outline}>
              <h2>{text.chaptersTitle}</h2>
              {chapters.length === 0 ? <p className={styles.muted}>{text.chaptersEmpty}</p> : (
                <ol>
                  {chapters.map((c) => (
                    <li key={c.id} data-level={c.level}>
                      <button type="button" aria-current={(active ?? chapters[0]?.id) === c.id ? "location" : undefined} onClick={() => { setActive(c.id); go(c.id); }}>
                        <span className={styles.num}>{c.level <= 1 && !c.number.includes(".") ? `${c.number}.` : c.number}</span><span className={styles.name}>{c.text}</span>
                        {c.count !== null && <span className={styles.count} aria-label={text.chapterComments(c.count)}>{c.count}</span>}
                      </button>
                    </li>
                  ))}
                </ol>
              )}
              <button type="button" className={styles.literature} onClick={() => { setTab("sources"); setPanel(true); }}><IconBook />{text.literature}</button>
            </nav>
            <ul className={styles.rows}>
              <li><button type="button" onClick={() => setNote("search")}><IconSearch />{text.findTool}<kbd>{text.findHint}</kbd></button></li>
              <li><button type="button" onClick={() => setNote("notes")}><IconNote />{text.mentorNotes}</button></li>
              {submission !== undefined && <li><a href={submission.href} title={submission.link.label}><IconVersions />{text.sentVersions}</a></li>}
              <li><button type="button" onClick={() => setNote("instructions")}><IconHelp />{text.instructions}</button></li>
              <li><button type="button" onClick={() => setNote("rules")}><IconRules />{text.taskRules}</button></li>
              {compare !== undefined && <li><a href={compare.href} title={compare.link.label}><IconCompare />{text.compareVersions}</a></li>}
            </ul>
            <ul className={`${styles.rows} ${styles.bottom}`}>
              <li><button type="button" onClick={() => setNote("display")}><IconView />{text.display}</button></li>
            </ul>
          </div>}
        panel={!panel ? null :
          <div className={styles.panelBody}>
            <div className={styles.tabs} role="tablist" aria-label={text.panelLabel}>
              {tabs.map((t) => (
                <button key={t.id} type="button" role="tab" id={`mentor-tab-${t.id}`} aria-selected={tab === t.id} aria-controls={`mentor-panel-${t.id}`}
                  onClick={() => setTab(t.id)}>{t.icon}{t.label}</button>
              ))}
            </div>
            <div role="tabpanel" id="mentor-panel-comments" aria-labelledby="mentor-tab-comments" hidden={tab !== "comments"} className={styles.pane}>
              <h2 className={styles.paneTitle}>{text.tabComments}</h2>
              <section id="plan-dorade" className={styles.planCard} aria-label={text.planTitle} data-open={planOpen}>
                <button type="button" className={styles.planHead} aria-expanded={planOpen} aria-controls="plan-dorade-body" onClick={() => setPlanOpen((v) => !v)}>
                  <IconClipboard /><span>{text.planTitle}</span><b>{revision.count}</b><IconChevronRight />
                </button>
                <div id="plan-dorade-body" className={styles.planBody} hidden={!planOpen}>
                  {revision.count === 0 && <p className={styles.muted}>{text.planEmpty}</p>}
                  {revision.banner}
                  {revision.action !== null && <div className={styles.acts}>{revision.action}</div>}
                </div>
              </section>
              {threads !== null && (
                <div className={styles.filters} role="group" aria-label={text.filtersLabel}>
                  {filters.map((f) => (
                    <button key={f.value} type="button" aria-pressed={threads.filter === f.value} onClick={() => threads.onFilter(f.value)}>
                      {f.label}<b>{f.count}</b>
                    </button>
                  ))}
                </div>
              )}
              <div className={styles.cards} data-work-comments ref={comment}>{comments}</div>
              {threads !== null && (
                <div className={styles.panelFoot}>
                  <button type="button" className={styles.tool} aria-label={text.prevThread} onClick={() => step(-1)}><IconUp /></button>
                  <button type="button" className={styles.tool} aria-label={text.nextThread} onClick={() => step(1)}><IconDown /></button>
                  <span>{text.threads(total)}</span>
                  <span className={styles.grow} />
                  <button type="button" className={styles.toolText} onClick={threads.onNew}><IconPlus />{text.newComment}</button>
                </div>
              )}
            </div>
            <div role="tabpanel" id="mentor-panel-work" aria-labelledby="mentor-tab-work" hidden={tab !== "work"} className={styles.pane}>
              {work}
            </div>
            <div role="tabpanel" id="mentor-panel-sources" aria-labelledby="mentor-tab-sources" hidden={tab !== "sources"} className={styles.pane}>
              {sources === null ? <p className={styles.muted}>{text.sourcesEmpty}</p> : <div className={styles.cards} data-work-below>{sources}</div>}
            </div>
          </div>}
        status={<div className={styles.statusRow}>
          <span className={styles.statusWords}>{words !== null && <><IconBars />{text.words(words)}</>}</span>
          <span className={styles.statusZoom}>
          <button type="button" className={styles.tool} aria-label={text.zoomOut} disabled={zoom <= ZOOMS[0]} onClick={() => setZoom(stepZoom(zoom, -1))}><IconMinus /></button>
          {text.zoomValue(zoom)}
          <button type="button" className={styles.tool} aria-label={text.zoomIn} disabled={zoom >= ZOOMS[ZOOMS.length - 1]!} onClick={() => setZoom(stepZoom(zoom, 1))}><IconPlus /></button>
        </span></div>}>
        <div className={styles.stage}>
          <div className={styles.paper} ref={paper} style={{ zoom: zoom / 100 }}>
            {sheet}
            <MarkNumbers paper={paper} cards={comment} onMarks={onMarks} />
          </div>
          <WorkMapRail marks={map.marks} height={map.height} onGo={map.go} />
          {hint && (
            <div className={styles.hintHost}>
              <p className={styles.hint} role="status"><IconInfo />{text.hint}
                <button type="button" aria-label={text.hintClose} onClick={closeHint}><IconClose /></button></p>
            </div>
          )}
        </div>
        <nav className={styles.bottomNav} aria-label={text.bottomNav}>
          <button type="button" onClick={() => { setSide(true); openDrawer(text.outline); }}><IconSidebarLeft />{text.navContents}</button>
          <button type="button" onClick={() => { setTab("sources"); setPanel(true); openDrawer(text.panelLabel); }}><IconBook />{text.tabSources}</button>
          <button type="button" disabled={threads === null} onClick={() => { setTab("comments"); setPanel(true); openDrawer(text.panelLabel); threads?.onNew(); }}><IconNote />{text.navNewComment}</button>
          <button type="button" onClick={() => { setTab("comments"); setPanel(true); openDrawer(text.panelLabel); }}><IconComment />{text.tabComments}</button>
          <button type="button" onClick={() => { setTab("work"); setPanel(true); openDrawer(text.panelLabel); }}><IconCheck />{text.navCheck}</button>
        </nav>
        {dialog}
        <Dialog open={note !== null} title={note === null ? "" : noteTitle[note]} onClose={() => { setNote(null); setQuery(""); }}
          actions={<Button onClick={() => { setNote(null); setQuery(""); }}>{text.close}</Button>}>
          {note === "notes" && <p>{text.mentorNotesEmpty}</p>}
          {note === "instructions" && <p>{text.instructionsEmpty}</p>}
          {note === "rules" && <p>{text.taskRulesEmpty}</p>}
          {note === "student" && <p><b>{studentName}</b><br />{title}<br />{stamp}</p>}
          {note === "display" && (
            <label className={styles.field}>{text.displayZoom}
              <select value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
                {ZOOMS.map((z) => <option key={z} value={z}>{text.zoomValue(z)}</option>)}
              </select>
            </label>
          )}
          {note === "map" && <WorkMapList marks={map.marks} onGo={(n) => { setNote(null); map.go(n); }} />}
          {note === "search" && (
            <div className={styles.find}>
              <input type="search" aria-label={text.findLabel} placeholder={text.findLabel} value={query} autoFocus onChange={(e) => setQuery(e.target.value)} />
              {found.length === 0 ? <p>{text.findNone}</p> : (
                <ul>
                  {found.map((f) => (
                    <li key={f.key}>
                      {f.href !== undefined ? <a href={f.href}>{f.label}</a>
                        : <button type="button" onClick={() => { setNote(null); setQuery(""); if (f.chapter) go(f.chapter); }}>{f.label}</button>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </Dialog>
      </EditorShell>
    </>
  );
}
