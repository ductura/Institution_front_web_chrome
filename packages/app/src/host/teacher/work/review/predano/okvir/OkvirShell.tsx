"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { chapterOfParagraph, keepKnown, loadReading, placeBookmark, readingKey, saveReading, toggleRead, totalWords, type Chapter, type Reading, type Store } from "./model";
import { Glyph, type GlyphName } from "./icons";
import { okvirMessages as t } from "./messages.hr";
import styles from "./okvir.module.css";
import { Downloads, MastActions, MoreTools, PocketBar, type PocketPanel } from "../alati";
import { ReviewButton } from "../osvrt";
import type { OkvirSlots, SlotContext } from "./slots";

export type Submission = {
  readonly student: string;
  readonly course: string;
  readonly title: string;
  /** Already formatted for the screen; null when the work has no receipt. */
  readonly submittedAt: string | null;
  readonly dueAt: string | null;
  readonly late: boolean;
  /** The type of work ("Diplomski rad"), shown as the cover kicker; absent: "Predani rad". */
  readonly kind?: string;
  /** The faculty line under the author on the cover; absent: no line (no read gives it yet). */
  readonly faculty?: string;
};

/** The places of the existing review the shell hands over to; the shell never re-implements them. */
export type OtherView = "sazetak" | "podrijetlo" | "reprodukcija" | "usporedba" | "izjava" | "izvoz";

/** A sent version, newest last. Only the submitted one is known until the server lists the others. */
export type SentVersion = { readonly n: number; readonly at: string | null; /** The full date, for the title and the label. */ readonly full?: string };

export type OkvirShellProps = {
  readonly documentId: string;
  readonly version: number | null;
  readonly chapters: readonly Chapter[];
  readonly state: "loading" | "ready" | "none" | "unavailable";
  readonly submission: Submission;
  readonly versions?: readonly SentVersion[];
  readonly slots?: OkvirSlots;
  /** "Od zadnjeg pregleda": the existing strip, handed in by the page. */
  readonly changes?: ReactNode;
  readonly onOtherView: (id: OtherView) => void;
  readonly liveHref: string;
  /** Where the logo and "Predani rad" lead: the list. Absent: the brand is not a link. */
  readonly listHref?: string;
  readonly store?: Store | null;
};

type View = "work" | "receipt" | "compare";
type Rail = "contents" | "comments" | "notes";
type Layer = "none" | "review" | "preview" | "menu" | "bookmark" | "downloads" | "more";
const defaultStore = (): Store | null => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };
const OTHERS: readonly { id: OtherView; label: string; icon: GlyphName }[] = [
  { id: "sazetak", label: t.moreSummary, icon: "ListTree" }, { id: "podrijetlo", label: t.moreOrigin, icon: "History" },
  { id: "reprodukcija", label: t.moreReplay, icon: "CirclePlay" }, { id: "izjava", label: t.moreDeclaration, icon: "FileCheck2" },
];
const excerpt = (text: string): string => (text.length > 160 ? `${text.slice(0, 157).trimEnd()}...` : text);

function Dialog({ label, title, onClose, children, foot }: { label: string; title: string; onClose: () => void; children: ReactNode; foot?: ReactNode }) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, [onClose]);
  return (
    <div className={styles.veilDialog} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={styles.dialog} role="dialog" aria-modal="true" aria-label={label}>
        <div className={styles.dtop}><h2>{title}</h2><button type="button" className={styles.iconBtn} aria-label={t.close} onClick={onClose}><Glyph name="X" /></button></div>
        <div className={styles.dbody}>{children}</div>
        {foot !== undefined && <div className={styles.dfoot}>{foot}</div>}
      </div>
    </div>
  );
}

/**
 * The shell of a submitted work, laid out as the reading package (dist/predaja) lays it out: top bar with the three
 * views, reading bar, paper with cover and chapters, the rail with the receipt card, contents and read marks, and the
 * bookmark of one paragraph. The other parts of the view plug in through `slots`; what is missing is not drawn.
 */
export default function OkvirShell({ documentId, version, chapters, state, submission, versions, slots = {}, changes, onOtherView, liveHref, listHref, store }: OkvirShellProps) {
  const storage = useMemo(() => (store === undefined ? defaultStore() : store), [store]);
  const key = readingKey(documentId, version);
  const [reading, setReading] = useState<Reading>(() => loadReading(storage, key));
  const [view, setView] = useState<View>("work");
  const [rail, setRail] = useState<Rail>("contents");
  const [sheet, setSheet] = useState(false);
  const [layer, setLayer] = useState<Layer>("none");
  const [current, setCurrent] = useState<string | null>(null);
  const [back, setBack] = useState<number | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);

  useEffect(() => { setReading(loadReading(storage, key)); }, [storage, key]);
  useEffect(() => { if (chapters.length > 0) setReading((r) => keepKnown(r, chapters)); }, [chapters]);
  const update = useCallback((next: Reading) => { setReading(next); saveReading(storage, key, next); }, [storage, key]);

  const readChapters = chapters.filter((c) => reading.read.includes(c.id)).length;
  const context: SlotContext = useMemo(() => ({ documentId, version, chapters, currentParagraph: current ?? reading.at, readChapters }), [documentId, version, chapters, current, reading.at, readChapters]);
  const words = totalWords(chapters);
  const readCount = chapters.filter((c) => reading.read.includes(c.id)).length;
  const sent: readonly SentVersion[] = versions ?? (version === null ? [] : [{ n: version, at: submission.submittedAt === null ? null : submission.submittedAt.split(" u ")[0]!.replace(/\s?\d{4}\.$/, "") }]);
  const textOf = useCallback((id: string | null): string | null => {
    if (id === null) return null;
    for (const c of chapters) { const p = c.paragraphs.find((q) => q.id === id); if (p) return p.text; }
    return null;
  }, [chapters]);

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
  const mark = (paragraphId: string) => update(placeBookmark(reading, paragraphId));
  const here = current ?? reading.at ?? chapters[0]?.paragraphs[0]?.id ?? null;
  const bookmarkChapter = reading.at === null ? -1 : chapterOfParagraph(chapters, reading.at);
  const currentChapter = here === null ? -1 : chapterOfParagraph(chapters, here);

  const choose = (next: View) => {
    setLayer("none"); setSheet(false);
    if (next === "compare" && slots.compare === undefined) { onOtherView("usporedba"); return; }
    setView(next);
  };
  const other = (id: OtherView) => { setLayer("none"); onOtherView(id); };
  const close = useCallback(() => setLayer("none"), []);
  const openRail = (which: Rail) => { setView("work"); setRail(which); setSheet(true); };

  const pane = (which: Rail): ReactNode => {
    if (which === "comments") return slots.sidePanels ? slots.sidePanels.comments(context) : <p className={styles.note}>{t.noComments}</p>;
    if (which === "notes") return slots.sidePanels ? slots.sidePanels.notes(context) : <p className={styles.note}>{t.noNotes}</p>;
    return (
      <>
        <ol className={styles.toc} aria-label={t.contents}>
          {chapters.map((c) => {
            const done = reading.read.includes(c.id);
            return (
              <li key={c.id} className={styles.tocrow} data-current={currentChapter === c.index || undefined} data-read={done || undefined}>
                <button type="button" className={styles.chlink} aria-label={t.mapOpen(c.title)} onClick={() => { setView("work"); jump(c.id); }}>
                  <span className={styles.num}>{bookmarkChapter === c.index ? <Glyph name="BookmarkCheck" size={15} /> : /^(literatura|popis literature|izvori|bibliografija)\b/i.test(c.title.trim()) ? <Glyph name="BookMarked" size={15} /> : String(c.index + 1).padStart(2, "0")}</span>
                  <span>{c.title}</span>
                </button>
                <button type="button" className={styles.check} aria-pressed={done} aria-label={done ? `${t.markUnread}: ${c.title}` : `${t.markRead}: ${c.title}`}
                  onClick={() => update(toggleRead(reading, chapters, c.id))}><Glyph name={done ? "CircleCheck" : "Circle"} size={17} /></button>
              </li>
            );
          })}
        </ol>
        <div className={styles.progress} title={t.privateNote}>
          <div className={styles.between}>
            <span>{t.progressLabel}</span>
            <b role="status" aria-label={t.progress(readCount, chapters.length)}>{t.progressOf(readCount, chapters.length)}</b>
          </div>
          <div className={styles.track} aria-hidden="true">{chapters.map((c) => <i key={c.id} data-done={reading.read.includes(c.id) || undefined} />)}</div>
        </div>
      </>
    );
  };
  const railTabs: readonly { id: Rail; label: string }[] = [
    { id: "contents", label: t.tabContents },
    { id: "comments", label: t.tabComments },
    { id: "notes", label: t.tabNotes },
  ];
  const pocketOpen = (panel: PocketPanel) => { if (panel === "submission") choose("receipt"); else openRail(panel); };
  const lastIndex = sent.length - 1;

  const savedText = textOf(reading.at);
  const hereText = textOf(here);

  return (
    <div className={styles.frame}>
    <section className={styles.root} aria-label={t.region} data-okvir data-view={view}>
      <header className={styles.mast}>
        <div className={styles.brand}>
          {listHref !== undefined
            ? <a className={styles.brandLink} href={listHref} aria-label={t.backToList} title={t.backToList}><span className={styles.brandName}>{t.brandName}</span></a>
            : <span className={styles.brandName}>{t.brandName}</span>}
          <i className={styles.brandSep} aria-hidden="true" />
          <span className={styles.brandLabel}>{t.brandLabel}</span>
        </div>
        <nav aria-label={t.mast}>
          <button type="button" className={styles.nav} aria-current={view === "work" ? "page" : undefined} onClick={() => choose("work")}><Glyph name="BookOpen" size={17} />{t.viewWork}</button>
          <button type="button" className={styles.nav} aria-current={view === "compare" ? "page" : undefined} onClick={() => choose("compare")}><Glyph name="Columns2" size={17} />{t.viewCompare}</button>
          <button type="button" className={styles.nav} aria-current={view === "receipt" ? "page" : undefined} onClick={() => choose("receipt")}><Glyph name="FileCheck2" size={17} />{t.viewReceipt}</button>
        </nav>
        <div className={styles.actions}>
          <span className={styles.mastTools}><MastActions onDownloads={() => setLayer("downloads")} onMore={() => setLayer("more")} /></span>
          {slots.review && <span className={styles.reviewSlot}><ReviewButton done={false} onClick={() => setLayer("review")} /></span>}
        </div>
      </header>

      <div className={styles.spread}>
        <main className={styles.reading}>
          {view === "work" && (
            <div className={styles.bar}>
              <p className={styles.metabar}>
                <Glyph name="LockKeyhole" size={16} />
                <strong>{t.version(version)}</strong>
                <span>{t.wordsOf(words)}</span>
                <span className={styles.ext}>{t.chaptersOf(chapters.length)}</span>
              </p>
              <div className={styles.barRow}>
                <button type="button" className={`${styles.iconBtn} ${styles.markBtn}`} data-act="bookmark" aria-label={t.bookmark} title={t.bookmark}
                  disabled={chapters.length === 0} onClick={() => setLayer("bookmark")}><Glyph name={reading.at === null ? "Bookmark" : "BookmarkCheck"} /></button>
                {slots.tools?.(context)}
              </div>
            </div>
          )}
          <div className={styles.flow} ref={scroller} tabIndex={-1} onScroll={onScroll}>
            {view === "work" && (() => {
              const paper = <Paper {...{ chapters, state, submission, reading, flash, slots, context, onMark: mark, onRead: (id: string) => update(toggleRead(reading, chapters, id)), onReview: () => setLayer("review") }} />;
              return slots.wrap ? slots.wrap(paper, context) : paper;
            })()}
            {view === "compare" && slots.compare?.(context)}
            {view === "receipt" && (slots.receipt ? slots.receipt(context) : <Receipt submission={submission} version={version} sent={sent} onVersion={(n) => (n === version ? undefined : choose("compare"))} onDeclaration={() => other("izjava")} />)}
          </div>
        </main>
        <aside className={styles.rail} data-shown={sheet || undefined} aria-label={t.railLabel}>
          <div className={styles.sheetHead}><b>{t.sheetHead}</b><button type="button" className={styles.iconBtn} aria-label={t.sheetClose} onClick={() => setSheet(false)}><Glyph name="X" /></button></div>
          <div className={styles.wide}>
            <div className={styles.proof} aria-label={t.proofTitle}>
              <div className={styles.between}>
                <h2>{t.proofTitle}</h2>
                <span className={styles.status}><Glyph name="CircleCheck" size={15} />{submission.late ? t.statusLate : t.statusSubmitted}</span>
              </div>
              {submission.submittedAt !== null && <p className={styles.dateline}><Glyph name="CalendarDays" size={16} />{submission.submittedAt}</p>}
              {sent.length > 0 && (
                <div className={styles.timeline} role="group" aria-label={t.timeline}>
                  {sent.map((v, i) => (
                    <button key={v.n} type="button" className={i === lastIndex ? styles.final : undefined} title={v.full} aria-label={v.full === undefined ? undefined : `${t.versionShort(v.n)}, ${v.full}`} onClick={() => choose(i === lastIndex ? "receipt" : "compare")}>
                      <i aria-hidden="true" /><b>{t.versionShort(v.n)}</b>{v.at !== null && <small>{v.at}</small>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className={styles.sideTabs} role="tablist">
            {railTabs.map((r) => <button key={r.id} type="button" role="tab" aria-selected={rail === r.id} onClick={() => setRail(r.id)}>{r.label}{r.id === "comments" && slots.commentCount ? <em className={styles.tabCount}>{slots.commentCount}</em> : null}</button>)}
          </div>
          <div className={styles.sidebody} role="tabpanel">{pane(rail)}</div>
          <div className={styles.last}>
            <button type="button" className={styles.soft} onClick={() => setLayer("preview")}><Glyph name="Eye" size={18} />{t.preview}</button>
            <button type="button" className={styles.iconBtn} aria-label={t.tools} title={t.tools} aria-haspopup="dialog" onClick={() => setLayer("menu")}><Glyph name="Ellipsis" /></button>
          </div>
        </aside>
      </div>
      {sheet && <button type="button" className={styles.veil} aria-label={t.sheetClose} onClick={() => setSheet(false)} />}
      {back !== null && view === "work" && <div className={styles.returnSpot}><button type="button" className={styles.primary} onClick={goBack} title={t.backNote}><Glyph name="ArrowLeft" size={17} />{t.back}</button></div>}

      <span className={styles.pocketWrap}><PocketBar active={sheet ? rail : view === "receipt" ? "submission" : null} onOpen={pocketOpen} /></span>

      {layer === "downloads" && (
        <Downloads version={version ?? 0} note={t.downloadsNote} onClose={close}
          handlers={{ work: () => other("izvoz"), print: () => { setLayer("none"); window.print(); } }} />
      )}
      {layer === "more" && (
        <MoreTools version={version ?? 0} onClose={close} links={{ mentor: null, replay: slots.links?.replay ?? null, defence: null, studio: null }}
          onChoose={(action) => {
            if (action === "whole") choose("work");
            else if (action === "compare") choose("compare");
            else if (action === "about") choose("receipt");
            else if (action === "student") setLayer("preview");
            else if (action === "download") setLayer("downloads");
            else { setLayer("none"); window.dispatchEvent(new CustomEvent("okvir:reading-settings")); }
          }} />
      )}

      {layer === "menu" && (
        <Dialog label={t.menuTitle} title={t.menuTitle} onClose={close}>
          <div className={styles.list}>
            <button type="button" className={styles.navrow} onClick={() => choose("work")}><Glyph name="BookOpen" /><span><b>{t.viewWork}</b><small>{t.menuWorkNote}</small></span></button>
            <button type="button" className={styles.navrow} onClick={() => choose("compare")}><Glyph name="Columns2" /><span><b>{t.viewCompare}</b><small>{t.menuCompareNote}</small></span></button>
            <button type="button" className={styles.navrow} onClick={() => choose("receipt")}><Glyph name="FileCheck2" /><span><b>{t.viewReceipt}</b><small>{t.menuReceiptNote}</small></span></button>
            {slots.review?.preview && <button type="button" className={styles.navrow} onClick={() => setLayer("preview")}><Glyph name="Eye" /><span><b>{t.preview}</b><small>{t.menuPreviewNote}</small></span></button>}
            <button type="button" className={styles.navrow} onClick={() => other("izvoz")}><Glyph name="Download" /><span><b>{t.download}</b><small>{t.menuExportNote}</small></span></button>
            {changes !== undefined && <div className={styles.since} aria-label={t.since}>{changes}</div>}
            <p className={styles.fine}>{t.menuOther}</p>
            {OTHERS.map((m) => <button key={m.id} type="button" className={styles.navrow} onClick={() => other(m.id)}><Glyph name={m.icon} /><span><b>{m.label}</b></span></button>)}
            <a className={styles.navrow} href={liveHref}><Glyph name="Maximize" /><span><b>{t.moreLive}</b><small>{t.menuLiveNote}</small></span></a>
          </div>
        </Dialog>
      )}
      {layer === "bookmark" && (
        <Dialog label={t.bookmark} title={t.bookmark} onClose={close}
          foot={<>{reading.at !== null && <button type="button" className={styles.soft} onClick={() => { update({ ...reading, at: null }); }}>{t.bookmarkRemove}</button>}<button type="button" className={styles.soft} onClick={close}>{t.close}</button></>}>
          <div className={styles.list}>
            <p className={styles.fine}>{t.bookmarkSaved}</p>
            {savedText !== null && reading.at !== null
              ? <><p>{excerpt(savedText)}</p><button type="button" className={styles.soft} onClick={() => { setLayer("none"); setView("work"); window.setTimeout(() => jump(reading.at as string), 0); }}>{t.bookmarkContinue}</button></>
              : <p>{t.bookmarkNothing}</p>}
            {hereText !== null && here !== null && (
              <>
                <p className={styles.fine}>{t.bookmarkCurrent}</p>
                <p>{excerpt(hereText)}</p>
                <button type="button" className={styles.primary} disabled={reading.at === here} onClick={() => { mark(here); setLayer("none"); }}>{reading.at === null ? t.bookmarkMarkHere : t.bookmarkMoveHere}</button>
              </>
            )}
            <p className={styles.fine}>{t.bookmarkFine}</p>
          </div>
        </Dialog>
      )}
      {layer === "review" && slots.review && slots.review.open(context, close)}
      {layer === "preview" && (
        <Dialog label={t.preview} title={t.preview} onClose={close}>
          {slots.review?.preview ? slots.review.preview(context, close) : <p className={styles.note}>{t.previewEmpty}</p>}
        </Dialog>
      )}
    </section>
    </div>
  );
}

function Paper({ chapters, state, submission, reading, flash, slots, context, onMark, onRead, onReview }: {
  chapters: readonly Chapter[]; state: OkvirShellProps["state"]; submission: Submission; reading: Reading; flash: string | null;
  slots: OkvirSlots; context: SlotContext; onMark: (id: string) => void; onRead: (id: string) => void; onReview: () => void;
}) {
  if (state === "loading") return <p className={styles.state} role="status">{t.loading}</p>;
  if (state === "unavailable") return <p className={styles.state}>{t.noText}</p>;
  if (state === "none" || chapters.length === 0) return <p className={styles.state}>{t.emptyWork}</p>;
  return (
    <article className={styles.sheet} aria-label={t.paper}>
      <header className={styles.cover}>
        <div className={styles.imprint}>
          <div className={styles.eyebrow}><em />{submission.kind ?? t.coverKicker}</div>
          <h1>{submission.title}</h1>
          <div className={styles.who}>
            <span className={styles.monogram} aria-hidden="true">{t.initials(submission.student)}</span>
            <div>
              <b>{submission.student}</b>
              {submission.faculty !== undefined && submission.faculty !== "" && <small>{submission.faculty}</small>}
            </div>
          </div>
        </div>
      </header>
      <div className={styles.blocks}>
        {chapters.map((c) => {
          const done = reading.read.includes(c.id);
          return (
            <section key={c.id} data-chapter={c.id} className={styles.chapter} aria-label={c.title}>
              <div className={styles.chapterHead}><h2>{`${c.index + 1}. ${c.title}`}</h2>{slots.chapterNote?.(c, context)}</div>
              {c.paragraphs.map((p) => {
                const heading = c.sub.some((s) => s.id === p.id);
                const marked = reading.at === p.id;
                return heading ? <h3 key={p.id} data-paragraph={p.id}>{p.text}</h3> : (
                  <div key={p.id} className={styles.para} data-paragraph={p.id} data-flash={flash === p.id || undefined} data-marked={marked || undefined}>
                    {slots.paragraph ? slots.paragraph(p, { chapter: c.title, position: c.paragraphs.filter((q) => !c.sub.some((s) => s.id === q.id)).findIndex((q) => q.id === p.id) + 1, section: c.index }, context) : <p>{p.text}</p>}
                    <div className={styles.margin}>
                      <button type="button" className={styles.pin} aria-pressed={marked} aria-label={marked ? t.paragraphMarked : t.paragraphMark} title={marked ? t.paragraphMarked : t.paragraphMark} onClick={() => onMark(p.id)}><Glyph name={marked ? "BookmarkCheck" : "BookmarkPlus"} size={16} /></button>
                      {slots.margin?.(p, context)}
                    </div>
                  </div>
                );
              })}
              <div className={styles.end}>
                <button type="button" className={styles.endmark} aria-pressed={done} onClick={() => onRead(c.id)}><Glyph name={done ? "CircleCheck" : "Circle"} size={19} />{done ? t.endMarkedRead : t.endMarkRead}</button>
                {c.index + 1 === chapters.length && slots.review && <button type="button" className={styles.endmark} onClick={onReview}><Glyph name="Feather" size={19} />{t.review}</button>}
              </div>
            </section>
          );
        })}
        <p className={styles.colophon}>{t.endLast}</p>
      </div>
    </article>
  );
}

function Receipt({ submission, version, sent, onVersion, onDeclaration }: {
  submission: Submission; version: number | null; sent: readonly SentVersion[]; onVersion: (n: number) => void; onDeclaration: () => void;
}) {
  const r = t.receiptRows;
  const rows: readonly [string, string][] = [
    [r.student, submission.student], [r.course, submission.course], [r.task, submission.title],
    [r.version, version === null ? "-" : String(version)],
    [r.submitted, submission.submittedAt ?? "-"], [r.due, submission.dueAt ?? "-"],
    [submission.late ? r.late : r.onTime, ""],
  ];
  return (
    <article className={`${styles.sheet} ${styles.alt}`} aria-label={t.receiptHeading}>
      <p className={styles.eyebrow}><em />{t.receiptEyebrow}</p>
      <h1>{t.receiptHeading}</h1>
      <div className={styles.details}>
        {rows.map(([k, v]) => <div key={k} className={styles.pair}><span>{k}</span>{v !== "" && <strong>{v}</strong>}</div>)}
      </div>
      {sent.length > 0 && (
        <section className={styles.records}>
          <h2>{t.sentVersions}</h2>
          <div className={styles.details}>
            {[...sent].reverse().map((v, i) => (
              <div key={v.n} className={styles.pair}>
                <span>{t.versionShort(v.n)}</span><strong>{v.at ?? "-"}</strong>
                <button type="button" className={styles.option} onClick={() => onVersion(v.n)}>{i === 0 ? t.sentRead : t.sentCompare}</button>
              </div>
            ))}
          </div>
        </section>
      )}
      <section className={styles.records}>
        <h2>{t.attachments}</h2>
        <p>{t.attachmentsNote}</p>
        <button type="button" className={styles.option} onClick={onDeclaration}>{t.moreDeclaration}</button>
      </section>
    </article>
  );
}
