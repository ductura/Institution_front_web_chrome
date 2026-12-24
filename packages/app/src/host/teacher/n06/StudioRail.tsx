"use client";

import { HIDDEN_TIME } from "@/client/hidden-time";
import { useEffect, useId, useMemo, useRef, useState, type RefObject } from "react";
import { BASE_PATH } from "../../../bases";
import { OglIcon } from "@/components/editor/ogl-dialog/parts";
import { Icon as SampleIcon } from "../../editor/shell/sample-icons";
import { Icon as StudioIcon } from "./StudioIcons";
import { isTextBlock } from "./reading-blocks";
import { ReviewDialog } from "./ReviewDialogs";
import d from "./review-dialogs.module.css";

import type { SummaryOutcome } from "@/client/process-summary";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import { elementsById } from "../comments/along-text";
import { reviewPath, WORK_TYPES, type Context } from "../work/review/model";
import { submittedVersions, type N11Version } from "../n11/model";
import type { HandIn } from "./model";
import { curveOf } from "./curve-model";
import { workFrameMessages as t } from "./messages.hr";
import type { OutlineEntry } from "./outline-model";
import { sessionRows } from "./timeline-model";
import s from "./rail.module.css";

type RailProps = {
  studentName: string | null; context: Context | null; outline: readonly OutlineEntry[];
  receipt?: HandIn | null; versions?: readonly N11Version[];
  workHref: string; backHref?: string; summary?: SummaryOutcome | null; placed?: readonly PlacedThread[];
  onTool: (tool: "comments" | "mentor" | "tools" | "search" | "appearance" | "changes" | "timeline" | "sources" | "facts" | "studio" | "criteria" | "grade") => void;
  onClose: () => void; search: boolean; closeSearch: () => void; manuscript: RefObject<HTMLDivElement | null>;
};

// The rail glyphs not exposed by the shared icon components, from
// public/ogledni-rad/vendor/icons.js (Lucide, vendor/lucide-LICENSE.txt).
const railGlyphs = {
  UserRound: <><circle cx="12" cy="8" r="5" /><path d="M20 21a8 8 0 0 0-16 0" /></>,
  ChevronsUpDown: <><path d="m7 15 5 5 5-5" /><path d="m7 9 5-5 5 5" /></>,
  BookCopy: <><path d="M5 7a2 2 0 0 0-2 2v11" /><path d="M5.803 18H5a2 2 0 0 0 0 4h9.5a.5.5 0 0 0 .5-.5V21" /><path d="M9 15V4a2 2 0 0 1 2-2h9.5a.5.5 0 0 1 .5.5v14a.5.5 0 0 1-.5.5H11a2 2 0 0 1 0-4h10" /></>,
  NotebookPen: <><path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4" /><path d="M2 6h4" /><path d="M2 10h4" /><path d="M2 14h4" /><path d="M2 18h4" /><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z" /></>,
  ArrowLeft: <><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></>,
  GraduationCap: <><path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z" /><path d="M22 10v6" /><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5" /></>,
} as const;

function RailIcon({ name, size = 18 }: { name: keyof typeof railGlyphs; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{railGlyphs[name]}</svg>;
}

// Use only the blocks currently on the verified sheet. Refresh after a new revision or the editor's initial mount.
function useBlocks(manuscript: RailProps["manuscript"]) {
  const [blocks, setBlocks] = useState<ReadonlyMap<string, Element>>(new Map());
  useEffect(() => {
    const root = manuscript.current;
    if (!root) return;
    const read = () => setBlocks(elementsById(root));
    const observer = new MutationObserver(read);
    observer.observe(root, { subtree: true, childList: true, characterData: true });
    read();
    return () => observer.disconnect();
  }, [manuscript]);
  return blocks;
}

export function SearchDialog({ blocks, outline, jump, close }: {
  blocks: ReadonlyMap<string, Element>; outline: readonly OutlineEntry[]; jump: (id: string) => void; close: () => void;
}) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const term = query.trim().toLocaleLowerCase("hr");
  const headings = new Map(outline.map((e) => [e.id, e.text]));
  let chapter = "";
  const matches = term ? Array.from(blocks).flatMap(([id, node]) => {
    if (!isTextBlock(node)) return [];
    chapter = headings.get(id) ?? chapter;
    const text = node.textContent ?? "";
    const at = text.toLocaleLowerCase("hr").indexOf(term);
    if (at < 0) return [];
    const end = at + term.length;
    const tail = text.slice(end);
    return [{ id, label: <>{chapter && <small>{chapter}</small>}
      <span>{at > 36 && "…"}{text.slice(Math.max(0, at - 36), at)}
      <mark>{text.slice(at, end)}</mark>{tail.length > 68 ? tail.slice(0, 68).trimEnd() + "…" : tail}</span></> }];
  }) : outline.map((e) => ({ id: e.id, label: <><OglIcon name="FileText" size={15} />{e.text}</> }));
  const count = matches.length;
  const noun = new Intl.PluralRules("hr").select(count);
  const unit = noun === "one" ? "odlomku" : noun === "few" ? "odlomka" : "odlomaka";
  return <ReviewDialog search title="Pronađi u radu" close={close}>
    <label className={d.searchLabel}>Pronađi
      <input ref={input} type="search" autoComplete="off" placeholder="Riječ ili izraz"
        value={query} onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") { e.preventDefault(); close(); }
          if (e.key === "Enter" && matches[0]) jump(matches[0].id);
        }} />
    </label>
    <div className={d.results}>
      <p role="status">{!term ? (outline.length ? "Prijeđi na poglavlje" : "")
        : count ? "Pronađeno u " + count + " " + unit + "." : "Nema rezultata za ovaj izraz."}</p>
      {term && !count && <button type="button" className={d.jump} onClick={() => {
        setQuery("");
        input.current?.focus();
      }}><StudioIcon name="find" />Nova pretraga</button>}
      {matches.map(({ id, label }) => <button key={id} type="button" className={term ? d.result : d.jump} onClick={() => jump(id)}>{label}</button>)}
    </div>
  </ReviewDialog>;
}

const shortDay = new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", month: "numeric", day: "numeric" });

// The version list and the signed receipt can arrive in either order. The receipt wins for its revision.
function VersionGraph({ versions = [], receipt }: Pick<RailProps, "versions" | "receipt">) {
  const gradient = useId();
  const recent = submittedVersions(receipt ? [...versions, {
    kind: "submission", revision: receipt.version, savedMinute: receipt.submittedAt,
  }] : versions).slice(0, 3).reverse();
  if (recent.length === 0) return null;
  // Plot the actual revision numbers, never estimated word counts. One known version is a single point.
  const peak = Math.max(1, recent.at(-1)!.revision);
  const points = recent.map(({ revision, savedMinute }, i) => ({
    revision, savedMinute, x: recent.length === 1 ? 102 : 13 + 178 * i / (recent.length - 1),
    y: Math.round(70 - 55 * revision / peak),
  }));
  const first = points[0]!, last = points.at(-1)!;
  let path = `M${first.x} ${first.y}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    const dx = (b.x - a.x) * .38;
    path += ` C${a.x + dx} ${a.y} ${b.x - dx} ${b.y} ${b.x} ${b.y}`;
  }
  return <>
    <svg viewBox="0 0 204 76" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id={gradient} x2="0" y2="100%"><stop stopColor="currentColor" stopOpacity=".26" />
        <stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
      <path d={`${path} L${last.x} 76 L${first.x} 76Z`} fill={`url(#${gradient})`} />
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.8" />
      {points.map(({ x, y, revision }) => <g key={revision} stroke="currentColor">
        <path d={`M${x} ${y}V75`} opacity=".42" strokeDasharray="2 3" />
        <circle cx={x} cy={y} r="4" strokeWidth="1.5" fill={x === last.x ? "currentColor" : "var(--bg-rail)"} />
      </g>)}
      <circle cx={last.x} cy={last.y} r="9" fill="currentColor" opacity=".17" />
    </svg>
    <small className={s.versions}>{points.map(({ revision, savedMinute }) =>
      <span key={revision}><b>V{revision}</b>{savedMinute === null ? <small>{HIDDEN_TIME}</small> : <time dateTime={savedMinute}>{shortDay.format(new Date(savedMinute))}</time>}</span>)}</small>
  </>;
}

export function History({ summary, versions, receipt, open }: Pick<RailProps, "summary" | "versions" | "receipt"> & { open: () => void }) {
  const gradient = useId();
  const rows = useMemo(() => summary?.kind === "ok" ? sessionRows(summary.summary.sessions.items, []) : [], [summary]);
  const curve = useMemo(() => curveOf(rows, t.curveMonths), [rows]);
  return <button type="button" className={s.history} onClick={open}>
    <span>Razvoj rada<OglIcon name="History" /></span>
    {curve ? <>
      <svg viewBox="0 0 1000 300" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={gradient} x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".32" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
        <polygon points={curve.points.join(" ") + " 975,290"} fill={`url(#${gradient})`} />
        <polyline points={curve.points.join(" ")} fill="none" stroke="currentColor" strokeWidth="6" />
        {curve.ends.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === rows.length - 1 ? 19 : 12} fill="currentColor" />)}
      </svg>
      <small><span>{rows[0]?.day}</span><b>{curve.total} min</b>{rows.length > 1 && <span>{rows.at(-1)?.day}</span>}</small>
    </> : <VersionGraph versions={versions} receipt={receipt} />}
  </button>;
}

const empty: readonly PlacedThread[] = [];

/** The chapter under the reading marker, open comments per chapter and a jump that keeps focus on the sheet. */
export function useRailOutline({ outline, placed = empty, manuscript, onClose, search = false, closeSearch }: {
  outline: readonly OutlineEntry[]; placed?: readonly PlacedThread[]; manuscript: RailProps["manuscript"];
  onClose: () => void; search?: boolean; closeSearch?: () => void;
}) {
  const blocks = useBlocks(manuscript);
  const [active, setActive] = useState("");
  const counts = useMemo(() => {
    const counts = new Map<string, number>();
    const headings = new Set(outline.map((e) => e.id));
    const sections = new Map<string, string>();
    let section = "";
    for (const id of blocks.keys()) {
      if (headings.has(id)) section = id;
      if (section) sections.set(id, section);
    }
    for (const { thread, range, pending } of placed) {
      const id = range && sections.get(range.nodeId);
      if (id && !pending && thread.state !== "resolved") counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, [outline, blocks, placed]);
  useEffect(() => {
    if (!outline.length) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const scroller = manuscript.current?.parentElement;
      const marker = scroller ? scroller.getBoundingClientRect().top + Math.min(scroller.clientHeight / 4, 135) : 0;
      const at = outline.findLast((e) => (blocks.get(e.id)?.getBoundingClientRect().top ?? Infinity) <= marker);
      setActive(at?.id ?? outline[0]!.id);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    document.addEventListener("scroll", schedule, true);
    window.addEventListener("resize", schedule);
    return () => {
      document.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [outline, blocks, manuscript]);
  const jump = (id: string) => {
    const target = blocks.get(id);
    if (!(target instanceof HTMLElement) || !manuscript.current?.contains(target)) return;
    if (search) closeSearch?.();
    onClose();
    requestAnimationFrame(() => {
      if (!target.isConnected) return;
      if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
      target.scrollIntoView({ block: "start" });
      target.focus({ preventScroll: true });
    });
  };
  return { blocks, active, counts, jump };
}

export default function StudioRail({ studentName, context, outline, workHref, backHref, summary, versions, receipt, placed = empty,
  onTool, onClose, search, closeSearch, manuscript }: RailProps) {
  const initials = studentName?.trim().split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0]).join("").toLocaleUpperCase("hr");
  const { blocks, active, counts, jump } = useRailOutline({ outline, placed, manuscript, onClose, search, closeSearch });
  return <div className={s.rail}>
    <div>
      <button type="button" className={s.profile} onClick={() => onTool("facts")}>
        <span className={s.avatar}>{initials || <RailIcon name="UserRound" size={22} />}</span>
        <span className={s.who}><b>{studentName ?? t.noName}</b><small>{context ? WORK_TYPES[context.workType] : t.workKind}</small></span>
        <RailIcon name="ChevronsUpDown" size={15} />
      </button>
      {outline.length > 0 && <nav aria-label={t.outline} className={s.outline}>
        <h2>Sadržaj rada</h2>
        {outline.map((e, i) => <button key={e.id} type="button" data-level={e.level} onClick={() => jump(e.id)}
          aria-current={e.id === active ? "location" : undefined}>
          <span aria-hidden="true">{e.text.trim().toLocaleLowerCase("hr") === "literatura" ? <SampleIcon name="BookOpen" size={15} /> : `${i + 1}.`}</span>{e.text}
          {counts.has(e.id) && <small>{counts.get(e.id)}</small>}
        </button>)}
      </nav>}
      <RailTools workHref={workHref} onTool={onTool} />
    </div>
    <div className={s.footer}>
      <History summary={summary} versions={versions} receipt={receipt} open={() => onTool("timeline")} />
      <div className={s.links}>
        {backHref && <a href={backHref} aria-label={t.backToCourses}><RailIcon name="ArrowLeft" />Na kolegije</a>}
        <button type="button" onClick={() => onTool("sources")}><SampleIcon name="BookOpen" />Izvori</button>
      </div>
    </div>
    {search && <SearchDialog blocks={blocks} outline={outline} close={closeSearch} jump={jump} />}
  </div>;
}

/** The teacher's review tools, the same list in the reading rail and in the submitted work's side panel. */
export function RailTools({ workHref, onTool, className = s.tools }: Pick<RailProps, "workHref" | "onTool"> & { className?: string }) {
  return <div className={className}>
        <button type="button" onClick={() => onTool("search")} aria-keyshortcuts="Control+k Meta+k"><StudioIcon name="find" />Pronađi u radu<kbd aria-hidden="true">Ctrl K</kbd></button>
        <button type="button" onClick={() => onTool("mentor")}><RailIcon name="UserRound" />Mentorstvo</button>
        <a href={reviewPath(workHref, "podrijetlo")}><SampleIcon name="ListTree" />Karta rada</a>
        <button type="button" onClick={() => onTool("tools")}><RailIcon name="BookCopy" />Moji komentari</button>
        <button type="button" onClick={() => onTool("criteria")} aria-keyshortcuts="Alt+k"><SampleIcon name="ClipboardPenLine" />Kriteriji ocjenjivanja<kbd aria-hidden="true">Alt K</kbd></button>
        <button type="button" onClick={() => onTool("grade")} aria-keyshortcuts="Alt+g"><RailIcon name="GraduationCap" />Radna ocjena<kbd aria-hidden="true">Alt G</kbd></button>
        <a href={workHref + "/konzultacije"}><RailIcon name="NotebookPen" />Zapisnici</a>
        <button type="button" onClick={() => onTool("appearance")}><OglIcon name="SlidersHorizontal" />Prikaz</button>
        <a className={s.practice} href={BASE_PATH + "/studio60/index.html?studio=home"} target="_blank" rel="noopener noreferrer"
          title="Otvori vježbu u novoj kartici. Koristi samo ogledne podatke jer se promjene čuvaju u pregledniku.">
          <SampleIcon name="BookText" />Vježba na oglednom radu<span aria-hidden="true"><OglIcon name="ArrowUpRight" size={15} /></span>
        </a>
      </div>;
}
