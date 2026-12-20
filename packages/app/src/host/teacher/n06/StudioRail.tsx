"use client";

import { useEffect, useId, useMemo, useState, type RefObject } from "react";
import { BASE_PATH } from "../../../bases";
import { ReviewDialog } from "./ReviewDialogs";
import d from "./review-dialogs.module.css";

import type { SummaryOutcome } from "@/client/process-summary";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import { elementsById } from "../comments/along-text";
import { reviewPath, WORK_TYPES, type Context } from "../work/review/model";
import { submittedVersions, type N11Version } from "../n11/model";
import type { Facts } from "./model";
import { curveOf } from "./curve-model";
import { workFrameMessages as t } from "./messages.hr";
import type { OutlineEntry } from "./outline-model";
import { sessionRows } from "./timeline-model";
import s from "./rail.module.css";

type RailProps = {
  studentName: string | null; context: Context | null; outline: readonly OutlineEntry[];
  receipt?: Facts["receipt"]; versions?: readonly N11Version[];
  workHref: string; backHref?: string; summary?: SummaryOutcome | null; placed?: readonly PlacedThread[];
  onTool: (tool: "comments" | "mentor" | "tools" | "search" | "appearance" | "changes" | "timeline" | "sources" | "facts" | "studio" | "criteria" | "grade") => void;
  onClose: () => void; search: boolean; closeSearch: () => void; manuscript: RefObject<HTMLDivElement | null>;
};

const paths = {
  practice: "M3 4h6l3 2 3-2h6v15h-6l-3 2-3-2H3z M12 6v15",
  down: "m6 9 6 6 6-6", close: "M6 6l12 12M6 18 18 6", back: "M20 12H4l7-7M4 12l7 7",
  search: "M18 10.5A7.5 7.5 0 1 1 3 10.5a7.5 7.5 0 0 1 15 0zM16 16l5 5",
  mentor: "M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9M4 21a8 6 0 0 1 16 0",
  map: "M4 5h16M4 10h10M4 15h13M4 20h8M20 9v11",
  tools: "m3 21 11-11M5 19l1-8 7-7a5 5 0 0 1 7 7l-4 4h-5l2 2-2 2z",
  records: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h6",
  sources: "M20 17H6a2 2 0 0 0 0 4h14M4 19V5a2 2 0 0 1 2-2h14v14M9 3v14",
  appearance: "M3 7h3m5 0h10M3 17h10m5 0h3 M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0 M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0",
  time: "M12 7v5l3 2M4 6a9.5 9.5 0 1 1-1 10 M3 2v5h5",
};

function Icon({ name }: { name: keyof typeof paths }) {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>;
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

function SearchDialog({ blocks, outline, jump, close, version }: {
  version?: number;
  blocks: ReadonlyMap<string, Element>; outline: readonly OutlineEntry[]; jump: (id: string) => void; close: () => void;
}) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLocaleLowerCase("hr");
  const headings = new Map(outline.map((e) => [e.id, e.text]));
  let chapter = "";
  const matches = term ? Array.from(blocks).flatMap(([id, node]) => {
    chapter = headings.get(id) ?? chapter;
    const text = node.textContent ?? "";
    const at = text.toLocaleLowerCase("hr").indexOf(term);
    if (at < 0) return [];
    const end = at + term.length;
    const tail = text.slice(end);
    return [{ id, label: <>{chapter && <small>{chapter}</small>}
      <span>{at > 36 && "…"}{text.slice(Math.max(0, at - 36), at)}
      <mark>{text.slice(at, end)}</mark>{tail.length > 68 ? tail.slice(0, 68).trim() + "…" : tail}</span></> }];
  }) : outline.map((e) => ({ id: e.id, label: <><Icon name="sources" />{e.text}</> }));
  const count = matches.length;
  const noun = new Intl.PluralRules("hr").select(count);
  const unit = noun === "one" ? "odlomku" : noun === "few" ? "odlomka" : "odlomaka";
  return <ReviewDialog search title="Pronađi u radu" close={close}>
    <input type="search" autoComplete="off" aria-label="Traži u tekstu"
      placeholder={version ? "Riječ ili izraz u verziji " + version + "…" : "Riječ ili izraz…"}
      value={query} onChange={(e) => setQuery(e.target.value)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing) return;
        if (e.key === "Escape") { e.preventDefault(); close(); }
        if (e.key === "Enter" && matches[0]) jump(matches[0].id);
      }} />
    <div className={d.results}>
      <p role="status">{!term ? (outline.length ? "Pretraži odlomke rada ili se pomakni na poglavlje." : "Pretraži odlomke rada.")
        : count ? "Pronađeno u " + count + " " + unit + "." : "Nema rezultata za ovaj izraz."}</p>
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
      <span key={revision}><b>V{revision}</b><time dateTime={savedMinute}>{shortDay.format(new Date(savedMinute))}</time></span>)}</small>
  </>;
}

function History({ summary, versions, receipt, open }: Pick<RailProps, "summary" | "versions" | "receipt"> & { open: () => void }) {
  const gradient = useId();
  const rows = useMemo(() => summary?.kind === "ok" ? sessionRows(summary.summary.sessions.items, []) : [], [summary]);
  const curve = useMemo(() => curveOf(rows, t.curveMonths), [rows]);
  return <button type="button" className={s.history} onClick={open}>
    <span>Razvoj rada<Icon name="time" /></span>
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
export default function StudioRail({ studentName, context, outline, workHref, backHref, summary, versions, receipt, placed = empty,
  onTool, onClose, search, closeSearch, manuscript }: RailProps) {
  const initials = studentName?.trim().split(/\s+/).slice(0, 2).map((w) => Array.from(w)[0]).join("").toLocaleUpperCase("hr");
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
    if (search) closeSearch();
    onClose();
    requestAnimationFrame(() => {
      if (!target.isConnected) return;
      if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
      target.scrollIntoView({ block: "start" });
      target.focus({ preventScroll: true });
    });
  };
  return <div className={s.rail}>
    <div>
      <button type="button" className={s.profile} onClick={() => onTool("facts")}>
        <span className={s.avatar}>{initials || <Icon name="mentor" />}</span>
        <span className={s.who}><b>{studentName ?? t.noName}</b><small>{context ? WORK_TYPES[context.workType] : t.workKind}</small></span>
        <Icon name="down" />
      </button>
      {outline.length > 0 && <nav aria-label={t.outline} className={s.outline}>
        <h2>Sadržaj rada</h2>
        {outline.map((e, i) => <button key={e.id} type="button" data-level={e.level} onClick={() => jump(e.id)}
          aria-current={e.id === active ? "location" : undefined}>
          <span aria-hidden="true">{e.text.trim().toLocaleLowerCase("hr") === "literatura" ? <Icon name="sources" /> : `${i + 1}.`}</span>{e.text}
          {counts.has(e.id) && <small>{counts.get(e.id)}</small>}
        </button>)}
      </nav>}
      <div className={s.tools}>
        <button type="button" onClick={() => onTool("search")} aria-keyshortcuts="Control+k Meta+k"><Icon name="search" />Pronađi u radu<kbd aria-hidden="true">Ctrl K</kbd></button>
        <button type="button" onClick={() => onTool("mentor")}><Icon name="mentor" />Mentorstvo</button>
        <a href={reviewPath(workHref, "podrijetlo")}><Icon name="map" />Karta rada</a>
        <button type="button" onClick={() => onTool("tools")}><Icon name="tools" />Moji komentari</button>
        <button type="button" onClick={() => onTool("criteria")} aria-keyshortcuts="Alt+k"><Icon name="tools" />Kriteriji ocjenjivanja<kbd aria-hidden="true">Alt K</kbd></button>
        <button type="button" onClick={() => onTool("grade")} aria-keyshortcuts="Alt+g"><Icon name="tools" />Radna ocjena<kbd aria-hidden="true">Alt G</kbd></button>
        <a href={workHref + "/konzultacije"}><Icon name="records" />Zapisnici</a>
        <button type="button" onClick={() => onTool("appearance")}><Icon name="appearance" />Prikaz</button>
        <a className={s.practice} href={BASE_PATH + "/studio60/index.html?studio=home"} target="_blank" rel="noopener noreferrer"
          title="Otvori vježbu u novoj kartici. Koristi samo ogledne podatke jer se promjene čuvaju u pregledniku.">
          <Icon name="practice" />Vježba na oglednom radu<span aria-hidden="true">↗</span>
        </a>
      </div>
    </div>
    <div className={s.footer}>
      <History summary={summary} versions={versions} receipt={receipt} open={() => onTool("timeline")} />
      <div className={s.links}>
        {backHref && <a href={backHref} aria-label={t.backToCourses}><Icon name="back" />Na kolegije</a>}
        <button type="button" onClick={() => onTool("sources")}><Icon name="sources" />Izvori</button>
      </div>
    </div>
    {search && <SearchDialog version={receipt?.version} blocks={blocks} outline={outline} close={closeSearch} jump={jump} />}
  </div>;
}
