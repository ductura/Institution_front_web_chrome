"use client";

import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";

import { editorPanelLayoutsHr } from "@/lib/i18n/messages.hr";

import { commentsHr } from "../comments/messages.hr";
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
export function MentorTab({ children, onOpenPlan, chrome }: { children: ReactNode; onOpenPlan?: (() => void) | undefined; chrome?: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState<Show>("open");
  const [more, setMore] = useState(false);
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

  // The card's "⋯" menu lives on the card element (data-menu); the actions stay the Comments card's own buttons.
  const closeMenus = (except?: Element | null) => {
    root.current?.querySelectorAll("[data-cid][data-menu]").forEach((card) => {
      if (card === except) return;
      card.removeAttribute("data-menu");
      card.querySelector("[data-card-dots]")?.setAttribute("aria-expanded", "false");
    });
  };
  useEffect(() => {
    const away = (event: Event) => {
      const card = event.target instanceof Element ? event.target.closest("[data-cid][data-menu]") : null;
      if (event instanceof KeyboardEvent) {
        if (event.key !== "Escape") return;
        if (card && root.current?.contains(card)) card.querySelector<HTMLButtonElement>("[data-card-dots]")?.focus();
        closeMenus();
      } else if (!card) closeMenus();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", away);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", away); };
  }, []);
  const onThreadClick = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    const card = target.closest<HTMLElement>("[data-cid]");
    if (!card) return;
    const dots = target.closest("[data-card-dots]");
    if (dots) {
      const open = !card.hasAttribute("data-menu");
      closeMenus(card);
      card.toggleAttribute("data-menu", open);
      dots.setAttribute("aria-expanded", String(open));
      return;
    }
    // A click on the quote is "Pokaži u tekstu"; a click on a menu action closes the menu after the action ran.
    if (target.closest("[data-menu] [class*='actions'] button")) { closeMenus(); return; }
    const quote = target.closest("[class*='quote']");
    if (quote && quote.tagName !== "BUTTON" && !quote.closest("[class*='also']")) card.querySelector<HTMLButtonElement>("[data-act='show']")?.click();
  };

  const total = counts.open + counts.solved;
  const visible = show === "all" ? total : counts[show];
  const filters: Array<[Show, string, number]> = [["open", m.open, counts.open], ["solved", m.solved, counts.solved], ["all", m.all, total]];
  return <div className="mentor-tab" data-mentor-tab="" data-show={show} data-more={more ? "" : undefined} ref={root}>
    {/* The package's heading row ("Mentor", people icon). The "⋯" at its end opens what the Comments card's own parts hold
        (the state of the work, "Riješi redom", new comment, scope, the turn chips), which the package has no place for. */}
    <div className="mentor-tab__head">
      <h3>{m.heading}</h3>
      <svg className="mentor-tab__people" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.2" /><path d="M3 19c.7-3.2 3-4.8 6-4.8s5.3 1.6 6 4.8" /><path d="M16 5.2a3.1 3.1 0 010 5.8M18 14.6c1.7.6 2.7 2 3 4.4" /></svg>
    </div>
    {/* The package's `.person`: no frame; the mentor's name is not in the data, so the card names the role. */}
    <div className="mentor-tab__person">
      <span className="mentor-tab__avatar" aria-hidden="true">{m.initials}</span>
      <span className="mentor-tab__who"><b>{m.name}</b><small>{m.card}</small></span>
      <button type="button" className="mentor-tab__write" aria-label={m.ask} title={m.ask} onClick={() => askComment("")}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20l1.2-4.2L16.5 4.5a2 2 0 012.8 0l.2.2a2 2 0 010 2.8L8.2 18.8z" /><path d="M14.5 6.5l3 3" /></svg>
      </button>
    </div>
    {onOpenPlan && <button type="button" className="mentor-tab__plan" onClick={onOpenPlan} aria-label={m.planOpen}>
      <svg className="mentor-tab__clip" aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4.5h6V3H9zM8.5 11h7M8.5 15h5" /></svg>
      <span>{m.plan}</span><b>{counts.open}</b>
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
    </button>}
    <div className="mentor-tab__filters" role="group" aria-label={m.filters}>
      {filters.map(([id, label, n]) => <button key={id} type="button" className="mentor-tab__filter" aria-pressed={show === id} onClick={() => setShow(id)}>{label}<small>{n}</small></button>)}
      <button type="button" className="mentor-tab__dots" aria-expanded={more} aria-label={m.more} title={m.more} onClick={() => setMore((on) => !on)}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>
      </button>
    </div>
    {chrome ? <div className="mentor-tab__chrome">{chrome}</div> : null}
    {total > 0 && visible === 0 && <p className="rail-empty" role="status">{commentsHr.empty}</p>}
    <div className="mentor-tab__threads" onClick={onThreadClick}>{children}</div>
    <div className="mentor-tab__foot">
      <button type="button" className="mentor-tab__step" disabled={visible === 0} aria-label={m.prev} onClick={() => requestCommentStep(-1)}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 15l6-6 6 6" /></svg>
      </button>
      <button type="button" className="mentor-tab__step" disabled={visible === 0} aria-label={m.next} onClick={() => requestCommentStep(1)}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      <span>{m.topics(total)}</span>
      <button type="button" className="mentor-tab__ask" onClick={() => askComment("")}>
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>{m.ask}
      </button>
    </div>
  </div>;
}
