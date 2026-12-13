"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { chapterOfParagraph, keepKnown, loadReading, placeBookmark, readingKey, saveReading, toggleRead, totalWords, type Chapter, type Reading, type Store } from "./model";
import { okvirMessages as t } from "./messages.hr";
import styles from "./okvir.module.css";
import type { OkvirSlots, SlotContext } from "./slots";

export type Submission = {
  readonly student: string;
  readonly course: string;
  readonly title: string;
  /** Already formatted for the screen; null when the work has no receipt. */
  readonly submittedAt: string | null;
  readonly dueAt: string | null;
  readonly late: boolean;
};

/** The tab ids of the existing review the shell hands over to; the shell never re-implements them. */
export type OtherView = "sazetak" | "podrijetlo" | "reprodukcija" | "usporedba" | "izjava";

export type OkvirShellProps = {
  readonly documentId: string;
  readonly version: number | null;
  readonly chapters: readonly Chapter[];
  readonly state: "loading" | "ready" | "none" | "unavailable";
  readonly submission: Submission;
  readonly slots?: OkvirSlots;
  /** "Od zadnjeg pregleda": the existing strip, handed in by the page. */
  readonly changes?: ReactNode;
  readonly onOtherView: (id: OtherView) => void;
  readonly liveHref: string;
  readonly store?: Store | null;
};

type View = "work" | "receipt" | "compare";
type Rail = "contents" | "comments" | "notes";
const defaultStore = (): Store | null => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };
const MORE: readonly { id: OtherView; label: string }[] = [
  { id: "sazetak", label: t.moreSummary }, { id: "podrijetlo", label: t.moreOrigin },
  { id: "reprodukcija", label: t.moreReplay }, { id: "izjava", label: t.moreDeclaration },
];

/**
 * The shell of a submitted work, as the reading package lays it out: top bar, reading bar, contents with read marks
 * and a bookmark of one paragraph, cover and paper, a map of the work, and the strip since the last review. The other
 * parts of the view plug in through `slots`; what is missing is not drawn.
 */
export default function OkvirShell({ documentId, version, chapters, state, submission, slots = {}, changes, onOtherView, liveHref, store }: OkvirShellProps) {
  const storage = useMemo(() => (store === undefined ? defaultStore() : store), [store]);
  const key = readingKey(documentId, version);
  const [reading, setReading] = useState<Reading>(() => loadReading(storage, key));
  const [view, setView] = useState<View>("work");
  const [rail, setRail] = useState<Rail>("contents");
  const [sheet, setSheet] = useState(false);
  const [more, setMore] = useState(false);
  const [review, setReview] = useState<"none" | "review" | "preview">("none");
  const [current, setCurrent] = useState<string | null>(null);
  const [back, setBack] = useState<number | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);

  useEffect(() => { setReading(loadReading(storage, key)); }, [storage, key]);
  useEffect(() => { if (chapters.length > 0) setReading((r) => keepKnown(r, chapters)); }, [chapters]);
  const update = useCallback((next: Reading) => { setReading(next); saveReading(storage, key, next); }, [storage, key]);

  const context: SlotContext = useMemo(() => ({ documentId, version, chapters, currentParagraph: current ?? reading.at }), [documentId, version, chapters, current, reading.at]);
  const words = totalWords(chapters);
  const readCount = chapters.filter((c) => reading.read.includes(c.id)).length;
  const percent = chapters.length === 0 ? 0 : Math.round((readCount / chapters.length) * 100);

  const firstParagraphOf = useCallback((id: string): string => chapters.find((c) => c.id === id)?.paragraphs[0]?.id ?? id, [chapters]);
  const jump = useCallback((paragraphId: string) => {
    const box = scroller.current;
    const target = box?.querySelector<HTMLElement>(`[data-paragraph="${CSS.escape(paragraphId)}"], [data-chapter="${CSS.escape(paragraphId)}"]`);
    if (box === null || !target) return;
    setBack(box.scrollTop);
    target.scrollIntoView?.({ block: "start" });
    setCurrent(firstParagraphOf(paragraphId));
    setFlash(paragraphId);
    window.setTimeout(() => setFlash((f) => (f === paragraphId ? null : f)), 1600);
    setSheet(false);
  }, [firstParagraphOf]);
  const onScroll = () => {
    const box = scroller.current;
    if (box === null) return;
    const top = box.getBoundingClientRect().top;
    const first = [...box.querySelectorAll<HTMLElement>("[data-paragraph]")].find((el) => el.getBoundingClientRect().bottom > top + 4);
    const id = first?.dataset.paragraph;
    if (id) setCurrent(id);
  };
  const goBack = () => { if (back !== null && scroller.current) { scroller.current.scrollTop = back; setBack(null); } };
  const resume = () => { if (reading.at !== null) jump(reading.at); };
  const mark = (paragraphId: string) => update(placeBookmark(reading, paragraphId));
  const markHere = () => { const at = current ?? reading.at ?? chapters[0]?.paragraphs[0]?.id; if (at) mark(at); };
  const bookmarkChapter = reading.at === null ? -1 : chapterOfParagraph(chapters, reading.at);

  const choose = (next: View) => {
    if (next === "compare" && slots.compare === undefined) { onOtherView("usporedba"); return; }
    setView(next);
  };
  const close = () => setReview("none");

  const pane = (which: Rail): ReactNode => {
    if (which === "comments") return slots.sidePanels?.comments(context);
    if (which === "notes") return slots.sidePanels?.notes(context);
    return (
      <div className={styles.contents}>
        <h2 className={styles.railTitle}>{t.contents}</h2>
        <p className={styles.progress} role="status">{t.progress(readCount, chapters.length)}</p>
        <div className={styles.track} aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
        <ol className={styles.toc}>
          {chapters.map((c) => {
            const done = reading.read.includes(c.id);
            return (
              <li key={c.id} className={styles.tocRow} data-read={done || undefined}>
                <button type="button" className={styles.tocGo} onClick={() => { setView("work"); jump(c.id); }} aria-label={t.mapOpen(c.title)}>
                  <span className={styles.num}>{c.index + 1}</span>
                  <span className={styles.tocTitle}>{c.title}</span>
                  {bookmarkChapter === c.index && <span className={styles.pin} title={t.bookmark} aria-label={t.bookmark}>{PIN}</span>}
                </button>
                <button type="button" className={styles.check} aria-pressed={done} aria-label={done ? `${t.markUnread}: ${c.title}` : `${t.markRead}: ${c.title}`}
                  onClick={() => update(toggleRead(reading, chapters, c.id))}>{done ? CHECK : null}</button>
              </li>
            );
          })}
        </ol>
        <div className={styles.map} aria-label={t.map}>
          <h3 className={styles.mapTitle}>{t.map}</h3>
          <p className={styles.note}>{t.mapNote}</p>
          <div className={styles.bars}>
            {chapters.map((c) => (
              <button key={c.id} type="button" className={styles.seg} data-read={reading.read.includes(c.id) || undefined}
                style={{ flexGrow: Math.max(1, c.words) }} title={`${c.title}: ${t.chapterWords(c.words)}`}
                aria-label={t.mapOpen(c.title)} onClick={() => { setView("work"); jump(c.id); }} />
            ))}
          </div>
        </div>
        <p className={styles.note}>{t.privateNote}</p>
      </div>
    );
  };
  const railTabs: readonly { id: Rail; label: string }[] = [
    { id: "contents", label: t.tabContents },
    ...(slots.sidePanels ? [{ id: "comments" as const, label: t.tabComments }, { id: "notes" as const, label: t.tabNotes }] : []),
  ];

  return (
    <section className={styles.root} aria-label={t.region} data-okvir data-view={view}>
      <header className={styles.mast}>
        <nav className={styles.views} aria-label={t.mast}>
          <button type="button" aria-current={view === "work" ? "page" : undefined} onClick={() => choose("work")}>{t.viewWork}</button>
          <button type="button" aria-current={view === "compare" ? "page" : undefined} onClick={() => choose("compare")}>{t.viewCompare}</button>
          <button type="button" aria-current={view === "receipt" ? "page" : undefined} onClick={() => choose("receipt")}>{t.viewReceipt}</button>
        </nav>
        <div className={styles.actions}>
          <div className={styles.moreWrap}>
            <button type="button" className={styles.ghost} aria-expanded={more} aria-haspopup="true" onClick={() => setMore((m) => !m)}>{t.moreViews}</button>
            {more && (
              <ul className={styles.menu} role="menu">
                {MORE.map((m) => <li key={m.id} role="none"><button type="button" role="menuitem" onClick={() => { setMore(false); onOtherView(m.id); }}>{m.label}</button></li>)}
                <li role="none"><a role="menuitem" href={liveHref}>{t.moreLive}</a></li>
              </ul>
            )}
          </div>
          {slots.review?.preview && <button type="button" className={styles.ghost} onClick={() => setReview("preview")}>{t.preview}</button>}
          {slots.review && <button type="button" className={styles.primary} onClick={() => setReview("review")}>{t.review}</button>}
        </div>
      </header>

      {view === "work" && (
        <div className={styles.bar}>
          <p className={styles.meta}>{t.meta(version, words, chapters.length)}</p>
          <div className={styles.barTools}>
            <button type="button" className={styles.ghost} onClick={markHere} disabled={chapters.length === 0}>{reading.at === null ? t.bookmarkSet : reading.at === (current ?? reading.at) ? t.bookmarkClear : t.bookmarkMove}</button>
            {reading.at !== null && <button type="button" className={styles.ghost} onClick={resume}>{t.bookmarkResume}</button>}
            {slots.tools?.(context)}
          </div>
        </div>
      )}
      {view === "work" && changes !== undefined && <div className={styles.since} aria-label={t.since}>{changes}</div>}

      <div className={styles.body}>
        <div className={styles.scroll} ref={scroller} tabIndex={-1} onScroll={onScroll}>
          {view === "work" && <Paper {...{ chapters, state, submission, reading, flash, slots, context, onMark: mark, onNext: (i: number) => { const n = chapters[i + 1]; if (n) jump(n.id); } }} />}
          {view === "compare" && slots.compare?.(context)}
          {view === "receipt" && (slots.receipt ? slots.receipt(context) : <ReceiptCard submission={submission} version={version} onDeclaration={() => onOtherView("izjava")} />)}
        </div>
        <aside className={styles.rail} data-shown={sheet || undefined} aria-label={t.railLabel}>
          <div className={styles.railTabs} role="tablist">
            {railTabs.map((r) => <button key={r.id} type="button" role="tab" aria-selected={rail === r.id} onClick={() => setRail(r.id)}>{r.label}</button>)}
          </div>
          <button type="button" className={styles.sheetClose} onClick={() => setSheet(false)}>{t.sheetClose}</button>
          <div className={styles.railBody}>{pane(rail)}</div>
        </aside>
        {sheet && <div className={styles.veil} onClick={() => setSheet(false)} aria-hidden="true" />}
        {back !== null && view === "work" && <button type="button" className={styles.backBtn} onClick={goBack} title={t.backNote}>{t.back}</button>}
      </div>

      <nav className={styles.pocket} aria-label={t.mast}>
        <button type="button" onClick={() => { setView("work"); setSheet(false); }}>{t.pocketText}</button>
        <button type="button" onClick={() => { setRail("contents"); setSheet(true); }}>{t.pocketContents}</button>
        <button type="button" onClick={() => setMore((m) => !m)}>{t.pocketMore}</button>
      </nav>

      {review !== "none" && (
        <div className={styles.dialogWrap} role="dialog" aria-modal="true" aria-label={review === "review" ? t.review : t.preview}>
          {review === "review" ? slots.review?.open(context, close) : slots.review?.preview?.(context, close)}
        </div>
      )}
    </section>
  );
}

const PIN = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" /></svg>;
const CHECK = <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="M5 12l5 5 9-10" /></svg>;

function Paper({ chapters, state, submission, reading, flash, slots, context, onMark, onNext }: {
  chapters: readonly Chapter[]; state: OkvirShellProps["state"]; submission: Submission; reading: Reading; flash: string | null;
  slots: OkvirSlots; context: SlotContext; onMark: (id: string) => void; onNext: (index: number) => void;
}) {
  if (state === "loading") return <p className={styles.state} role="status">{t.loading}</p>;
  if (state === "unavailable") return <p className={styles.state}>{t.noText}</p>;
  if (state === "none" || chapters.length === 0) return <p className={styles.state}>{t.emptyWork}</p>;
  return (
    <article className={styles.paper} aria-label={t.paper}>
      <header className={styles.cover}>
        <p className={styles.kicker}>{t.coverKicker}</p>
        <h1>{submission.title}</h1>
        <p className={styles.by}>{t.coverBy(submission.student)}</p>
        <p className={styles.by}>{submission.course}</p>
        {submission.submittedAt !== null && <p className={styles.by}>{t.coverSubmitted(submission.submittedAt)}{submission.late ? `. ${t.coverLate}` : ""}</p>}
      </header>
      {chapters.map((c) => (
        <section key={c.id} data-chapter={c.id} className={styles.chapter} aria-label={c.title}>
          <h2>{c.title}</h2>
          {c.paragraphs.map((p) => {
            const heading = c.sub.some((s) => s.id === p.id);
            const here = reading.at === p.id;
            return heading ? <h3 key={p.id} data-paragraph={p.id}>{p.text}</h3> : (
              <div key={p.id} className={styles.row} data-paragraph={p.id} data-flash={flash === p.id || undefined} data-marked={here || undefined}>
                <p>{p.text}</p>
                <div className={styles.margin}>
                  <button type="button" className={styles.pinBtn} aria-pressed={here} aria-label={here ? t.paragraphMarked : t.paragraphMark} title={here ? t.paragraphMarked : t.paragraphMark} onClick={() => onMark(p.id)}>{PIN}</button>
                  {slots.margin?.(p, context)}
                </div>
              </div>
            );
          })}
          <p className={styles.end}>
            {c.index + 1 < chapters.length
              ? <button type="button" className={styles.ghost} onClick={() => onNext(c.index)}>{t.endNext}</button>
              : <span>{t.endLast}</span>}
          </p>
        </section>
      ))}
    </article>
  );
}

function ReceiptCard({ submission, version, onDeclaration }: { submission: Submission; version: number | null; onDeclaration: () => void }) {
  const r = t.receiptRows;
  const rows: readonly [string, string][] = [
    [r.student, submission.student], [r.course, submission.course], [r.task, submission.title],
    [r.version, version === null ? "-" : String(version)],
    [r.submitted, submission.submittedAt ?? "-"], [r.due, submission.dueAt ?? "-"],
    [submission.late ? r.late : r.onTime, ""],
  ];
  return (
    <section className={styles.receipt} aria-label={t.receiptTitle}>
      <h2>{t.receiptTitle}</h2>
      <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt>{v !== "" && <dd>{v}</dd>}</div>)}</dl>
      <button type="button" className={styles.ghost} onClick={onDeclaration}>{t.moreDeclaration}</button>
    </section>
  );
}
