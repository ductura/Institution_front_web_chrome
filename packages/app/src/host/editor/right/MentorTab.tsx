"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

import { editorPanelLayoutsHr } from "@/lib/i18n/messages.hr";

import { askComment } from "../comments/ask-comment";
import { requestCommentStep } from "../comments/comment-step";
import "./right-panel.css";

type Show = "open" | "solved" | "all";

const m = editorPanelLayoutsHr.mentorTab;

/**
 * STUD-4 (student package `commentsPane`): the Mentor tab. The mentor card, the "Plan dorade" row and the filters
 * stand above the comment cards; the foot has the step arrows, the count and "Pitaj mentora". The cards themselves
 * are the Comments card's (comments/CommentsPanel), which keeps every function; only the view is filtered here
 * (data-show on the root, data-resolved on a card) and the foot calls the card's own step and ask requests.
 */
export function MentorTab({ children, onOpenPlan }: { children: ReactNode; onOpenPlan: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState<Show>("open");
  const [counts, setCounts] = useState({ open: 0, solved: 0 });

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const read = () => {
      const cards = el.querySelectorAll("[data-cid]");
      const solved = el.querySelectorAll("[data-cid][data-resolved]").length;
      setCounts((prev) => (prev.open === cards.length - solved && prev.solved === solved ? prev : { open: cards.length - solved, solved }));
    };
    read();
    const watch = new MutationObserver(read);
    watch.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-resolved"] });
    return () => watch.disconnect();
  }, []);

  const total = counts.open + counts.solved;
  const filters: Array<[Show, string, number]> = [["open", m.open, counts.open], ["solved", m.solved, counts.solved], ["all", m.all, total]];
  return <div className="mentor-tab" data-mentor-tab="" data-show={show} ref={root}>
    <button type="button" className="mentor-tab__plan" onClick={onOpenPlan} aria-label={m.planOpen}>
      <span>{m.plan}</span><b>{counts.open}</b>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
    </button>
    <div className="mentor-tab__filters" role="group" aria-label={m.filters}>
      {filters.map(([id, label, n]) => <button key={id} type="button" className="mentor-tab__filter" aria-pressed={show === id} onClick={() => setShow(id)}>{label}<small>{n}</small></button>)}
    </div>
    <div className="mentor-tab__threads">{children}</div>
    <div className="mentor-tab__foot">
      <button type="button" className="mentor-tab__step" aria-label={m.prev} onClick={() => requestCommentStep(-1)}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 15l6-6 6 6" /></svg>
      </button>
      <button type="button" className="mentor-tab__step" aria-label={m.next} onClick={() => requestCommentStep(1)}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      <span>{m.topics(total)}</span>
      <button type="button" className="mentor-tab__ask" onClick={() => askComment("")}>{m.ask}</button>
    </div>
  </div>;
}
