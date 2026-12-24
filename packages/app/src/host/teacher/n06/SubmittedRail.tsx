"use client";

import { HIDDEN_TIME, HIDDEN_TIME_NOTE } from "@/client/hidden-time";
import { useId, type ReactNode, type RefObject } from "react";
import { Icon as SampleIcon } from "../../editor/shell/sample-icons";
import type { SummaryOutcome } from "@/client/process-summary";
import type { PlacedThread } from "@/components/teacher/TeacherComments";
import { submittedVersions, type N11Version } from "../n11/model";
import type { HandIn } from "./model";
import type { OutlineEntry } from "./outline-model";
import { History, RailTools, SearchDialog, useRailOutline } from "./StudioRail";
import { workFrameMessages as t } from "./messages.hr";
import { Icon as StudioIcon } from "./StudioIcons";
import r from "./rail.module.css";
import s from "./submitted-rail.module.css";

export type SubmittedTab = "contents" | "comments" | "tools";
type Tool = Parameters<typeof RailTools>[0]["onTool"];

// Lucide glyphs (public/ogledni-rad/vendor/lucide-LICENSE.txt) the shared icon sets do not expose.
const glyphs = {
  calendar: <><path d="M8 2v4" /><path d="M16 2v4" /><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M3 10h18" /></>,
  done: <><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></>,
  arrowLeft: <><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></>,
} as const;
function Glyph({ name, size = 15 }: { name: keyof typeof glyphs; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{glyphs[name]}</svg>;
}

const longDate = new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", day: "numeric", month: "long", year: "numeric" });
const clock = new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", hour: "2-digit", minute: "2-digit" });
const shortDay = new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", day: "numeric", month: "numeric" });

type Props = {
  receipt: HandIn; versions: readonly N11Version[]; outline: readonly OutlineEntry[];
  placed: readonly PlacedThread[]; open: number; manuscript: RefObject<HTMLDivElement | null>;
  summary: SummaryOutcome | null; workHref: string; backHref: string;
  tab: SubmittedTab; setTab: (tab: SubmittedTab) => void; onTool: Tool; onVersions: () => void;
  /** Absent in the drawer layout, where the header keeps the only "Prikaz studenta". */
  onPreview?: () => void;
  onClose: () => void; search: boolean; closeSearch: () => void;
  comments: ReactNode; tools: ReactNode;
};

/** The submitted work's side panel: the submission without a frame, then contents, comments and the review tools. */
export default function SubmittedRail({ receipt, versions, outline, placed, open, manuscript, summary, workHref, backHref,
  tab, setTab, onTool, onVersions, onPreview, onClose, search, closeSearch, comments, tools }: Props) {
  const ids = useId();
  const { blocks, active, counts, jump } = useRailOutline({ outline, placed, manuscript, onClose, search, closeSearch });
  const at = receipt.submittedAt === null ? null : new Date(receipt.submittedAt);
  const line = submittedVersions([...versions, { kind: "submission", revision: receipt.version, savedMinute: receipt.submittedAt }])
    .filter(({ revision }) => revision <= receipt.version).slice(0, 4).reverse();
  // The name carries the visible labels in the order shown, so voice control can match them (WCAG 2.5.3).
  const lineName = "Predane verzije, otvorena V" + receipt.version + ": "
    + line.map(({ revision, savedMinute }) => "V" + revision + " " + (savedMinute === null ? HIDDEN_TIME : shortDay.format(new Date(savedMinute)))).join(" ");
  const tabs: readonly [SubmittedTab, string, number | null][] = [["contents", "Sadržaj", null], ["comments", "Komentari", open], ["tools", "Alati", null]];
  const pick = (next: SubmittedTab) => () => setTab(next);
  return <div className={s.rail}>
    <section className={s.receipt} aria-labelledby={ids + "h"}>
      <div className={s.head}>
        <h2 id={ids + "h"}>Predaja</h2>
        <span className={s.state}><Glyph name="done" size={13} />Predano</span>
      </div>
      <p className={s.when}><Glyph name="calendar" />{at === null || receipt.submittedAt === null ? <span>{HIDDEN_TIME_NOTE}</span> : <time dateTime={receipt.submittedAt}>{longDate.format(at)} u {clock.format(at)}</time>}</p>
      {line.length > 0 && <button type="button" className={s.line} aria-haspopup="dialog" aria-label={lineName} onClick={onVersions}>
        {line.map(({ revision, savedMinute }) => <span key={revision} data-current={revision === receipt.version || undefined}>
          <b>V{revision}</b><i aria-hidden="true" />{" "}{savedMinute === null ? <span>{HIDDEN_TIME}</span> : <time dateTime={savedMinute}>{shortDay.format(new Date(savedMinute))}</time>}{" "}
        </span>)}
      </button>}
    </section>
    <div className={s.tabs} role="tablist" aria-label="Pregled rada">
      {tabs.map(([id, label, count]) => <button key={id} type="button" role="tab" id={ids + id} aria-controls={ids + id + "p"}
        aria-selected={tab === id} tabIndex={tab === id ? 0 : -1} onClick={pick(id)} onKeyDown={(event) => {
          const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
          if (!step) return;
          event.preventDefault();
          const next = tabs[(tabs.findIndex(([k]) => k === id) + step + tabs.length) % tabs.length]![0];
          setTab(next);
          requestAnimationFrame(() => document.getElementById(ids + next)?.focus());
        }}>
        {label}{count !== null && count > 0 && <small>{count}</small>}
      </button>)}
    </div>
    <div className={s.body}>
      <div role="tabpanel" id={ids + "contentsp"} aria-labelledby={ids + "contents"} hidden={tab !== "contents"}>
        {outline.length > 0 ? <nav aria-label={t.outline} className={s.toc}>
          {outline.map((e, i) => <button key={e.id} type="button" data-level={e.level} onClick={() => jump(e.id)}
            aria-current={e.id === active ? "location" : undefined}>
            <span aria-hidden="true">{e.text.trim().toLocaleLowerCase("hr") === "literatura" ? <SampleIcon name="BookOpen" size={14} /> : String(i + 1).padStart(2, "0")}</span>
            {e.text}{counts.has(e.id) && <small aria-label={counts.get(e.id) + " otvorenih komentara"}>{counts.get(e.id)}</small>}
          </button>)}
        </nav> : <p className={s.empty}>Rad nema naslova poglavlja.</p>}
        <div className={r.rail + " " + s.kit}><History summary={summary} versions={versions} receipt={receipt} open={() => onTool("timeline")} /></div>
      </div>
      <div role="tabpanel" id={ids + "commentsp"} aria-labelledby={ids + "comments"} hidden={tab !== "comments"}>{comments}</div>
      <div role="tabpanel" id={ids + "toolsp"} aria-labelledby={ids + "tools"} hidden={tab !== "tools"}>
        <div className={r.rail + " " + s.kit}><RailTools workHref={workHref} onTool={onTool} /></div>
        {tools}
        <div className={r.rail + " " + s.kit}><div className={r.links}>
          {backHref && <a href={backHref}><Glyph name="arrowLeft" size={17} />{t.backToCourses}</a>}
          <button type="button" onClick={() => onTool("sources")}><SampleIcon name="BookOpen" />Izvori</button>
        </div></div>
      </div>
    </div>
    <div className={s.foot}>
      {onPreview && <button type="button" onClick={onPreview}><StudioIcon name="eye" size={16} />Prikaz studenta</button>}
      <button type="button" aria-label="Svi alati" onClick={pick("tools")}><SampleIcon name="Ellipsis" size={18} /></button>
    </div>
    {search && <SearchDialog blocks={blocks} outline={outline} close={closeSearch} jump={jump} />}
  </div>;
}
