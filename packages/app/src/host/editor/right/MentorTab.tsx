"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { editorPanelLayoutsHr } from "@/lib/i18n/messages.hr";

import { useDialogRequest } from "@/components/editor/commands/dialog-request";
import { requestConsult, type ConsultPart } from "./consult-request";
import { mentorWindowsHr } from "./mentor-windows/messages.hr";
import { PlanWindow } from "./mentor-windows/PlanWindow";
import { askComment } from "../comments/ask-comment";
import { requestCommentStep } from "../comments/comment-step";
import { requestCommentMore } from "../comments/comment-more";
import { StudentPanelIcon } from "./StudentPanelIcon";
import "./right-panel.css";

type Show = "open" | "solved" | "all";

const m = editorPanelLayoutsHr.mentorTab;
const w = mentorWindowsHr;

/**
 * STUD-4 (student package `commentsPane`): the Mentor tab. The mentor's row and the filters
 * stand above the comment cards, "Uz mentora" (plan, consultations) below them; the foot has the step arrows, the count and "Pitaj mentora". The cards themselves
 * are the Comments card's (comments/CommentsPanel), which keeps every function; only the view is filtered here
 * (data-show on the root, data-resolved on a card) and the foot calls the card's own step and ask requests.
 */
export function MentorTab({ children, onOpenPlan, canAsk = true }: { children: ReactNode; onOpenPlan?: (() => void) | undefined; canAsk?: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState<Show>("open");
  const [counts, setCounts] = useState({ open: 0, solved: 0, failed: false });
  const [at, setAt] = useState("");
  const [planOpen, setPlanOpen] = useState(false);
  useDialogRequest("plan", () => setPlanOpen(true), onOpenPlan !== undefined);
  // The consultation windows are the Work tab's: switch there, then ask for the window (consult-request.ts waits for it).
  const consult = (part: ConsultPart) => { onOpenPlan?.(); requestConsult(part); };

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const read = () => {
      const cards = el.querySelectorAll("[data-cid]");
      const solved = el.querySelectorAll("[data-cid][data-resolved]").length;
      const failed = el.querySelector("[data-comments-failed]") !== null;
      setCounts((prev) => (prev.open === cards.length - solved && prev.solved === solved && prev.failed === failed ? prev : { open: cards.length - solved, solved, failed }));
      setAt(el.querySelector('[data-view="current"] [data-card-chapter]')?.textContent ?? "");
    };
    read();
    const watch = new MutationObserver(read);
    watch.observe(el, { childList: true, subtree: true, attributes: true, characterData: true, attributeFilter: ["data-resolved", "data-view", "data-comments-failed"] });
    return () => watch.disconnect();
  }, []);

  const total = counts.open + counts.solved;
  const visible = show === "all" ? total : counts[show];
  const filters: Array<[Show, string, number]> = [["open", m.open, counts.open], ["solved", m.solved, counts.solved], ["all", m.all, total]];
  return <div className="mentor-tab" data-mentor-tab="" data-show={show} ref={root}>
    <h3 className="visually-hidden">{m.heading}</h3>
    {/* Uredjivac-paneli: no frame; the mentor's name is not in the data, so the row names the role and, below it, the chapter of
        the open comment. Daniel 18. 12.: the "⋯" at its end opens one window (comments/MoreWindow) with what the Comments card
        holds beyond the cards. */}
    <div className="mentor-tab__person">
      <span className="mentor-tab__avatar" aria-hidden="true">{m.initials}</span>
      <span className="mentor-tab__who"><b>{m.name}</b><small>{at ? w.commentAt(at) : m.card}</small></span>
      {total > 1 && <span className="mentor-tab__bar" aria-hidden="true"><i style={{ inlineSize: `${(counts.solved / total) * 100}%` }} /></span>}
      <button type="button" className="mentor-tab__dots" aria-haspopup="dialog" aria-label={m.more} title={m.more} onClick={() => requestCommentMore()}>
        <StudentPanelIcon name="more" size={16} />
      </button>
    </div>
    {!counts.failed && <div className="mentor-tab__filters" role="group" aria-label={m.filters}>
      {filters.map(([id, label, n]) => <button key={id} type="button" className="mentor-tab__filter" aria-pressed={show === id} onClick={() => setShow(id)}>{label}<small>{n}</small></button>)}
    </div>}
    {total > 0 && visible === 0 && (show === "open"
      ? <div className="mentor-tab__done" role="status"><b>{w.allSolved}</b><p>{w.allSolvedNote}</p></div>
      : <p className="rail-empty" role="status">{w.emptyView}</p>)}
    <div className="mentor-tab__threads">{children}</div>
    <div className="mentor-tab__group" role="group" aria-label={w.withMentor}>
      <p className="mentor-tab__title">{w.withMentor}</p>
      {onOpenPlan && <button type="button" className="mentor-tab__row mentor-tab__plan" aria-haspopup="dialog" onClick={() => setPlanOpen(true)} title={m.planOpen}>
        <StudentPanelIcon name="plan" /><span>{m.plan}</span>{!counts.failed && <b>{counts.open}</b>}<StudentPanelIcon name="go" size={16} />
      </button>}
      <button type="button" className="mentor-tab__row mentor-tab__consult" onClick={() => consult("slots")}>
        <StudentPanelIcon name="people" /><span>{w.consult.title}</span><StudentPanelIcon name="go" size={16} />
      </button>
      <button type="button" className="mentor-tab__row mentor-tab__minutes" onClick={() => consult("records")}>
        <StudentPanelIcon name="write" /><span>{w.consult.minutes}</span><StudentPanelIcon name="go" size={16} />
      </button>
    </div>
    {!counts.failed && <div className="mentor-tab__foot" data-empty={total === 0 ? "" : undefined}>
      {total > 0 && <><button type="button" className="mentor-tab__step" disabled={visible === 0} aria-label={m.prev} onClick={() => requestCommentStep(-1)}>
        <StudentPanelIcon name="prev" />
      </button>
      <button type="button" className="mentor-tab__step" disabled={visible === 0} aria-label={m.next} onClick={() => requestCommentStep(1)}>
        <StudentPanelIcon name="next" />
      </button>
      <span>{m.topics(visible)}</span></>}
      <button type="button" className="mentor-tab__ask" disabled={!canAsk} onClick={() => askComment("")}>
        <StudentPanelIcon name="ask" />{m.ask}
      </button>
    </div>}
    {onOpenPlan && planOpen && <PlanWindow open onClose={() => setPlanOpen(false)} openCount={counts.open} solvedCount={counts.solved} onOpenWork={onOpenPlan} />}
  </div>;
}
