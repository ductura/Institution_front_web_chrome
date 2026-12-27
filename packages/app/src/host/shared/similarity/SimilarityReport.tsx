"use client";

// PODUDARNOST: the report of "Provjera podudarnosti". On the left the work with its places marked, on the right the
// chosen place beside the same passage of the source, and under it the sources. One place is chosen at a time; the
// map, the text, the arrows and the sources all choose the same one.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

import { similarityCopyHref, sourceAddress, type SimilarityDone, type SimilarityExclusionReason, type SimilarityReport as Report } from "../../../../../../src/client/work-similarity";
import type { ActionOutcome } from "../report-exclusions/port";
import { ExcludedSources, ExcludeSource } from "./Exclusions";
import { First, Fix, Why } from "./Explanation";
import { similarityMessages as t } from "./messages.hr";
import { AssignmentNote, changes, SettingsPanel } from "./SettingsPanel";
import { calculator, DEFAULT, fromAssignment, sameSettings, sourceKind, type Settings, type SourceKind } from "./settings";
import { CATEGORIES, EVERYTHING, excludedNow, numbered, paragraphs, parts, shown, step, type Filter, type NumberedSource, type Part, type Piece, type Place } from "./model";
import styles from "./similarity.module.css";

const at = (n: number): CSSProperties => ({ "--n": n } as CSSProperties);
const New = () => <span className="visually-hidden"> {t.newWindow}</span>;

const Passage = ({ all }: { all: readonly Part[] }) => <>{all.map((part, i) => part.same ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>)}</>;

const Text = memo(function Text({ lines, chosen, onChoose }: { lines: readonly (readonly Piece[])[]; chosen: number | null; onChoose: (index: number) => void }) {
  return <>{lines.map((line, i) => <p key={i}>{line.map((piece, k) => {
    const { place } = piece;
    if (place === null) return piece.notCompared ? <span key={k} className={styles.skipped}>{piece.text}</span> : piece.text;
    // The first piece of a place is its button; the rest of the same place answers to the pointer only.
    const first = piece.first
      ? { id: `mjesto-${place.index}`, role: "button", tabIndex: 0, "aria-pressed": place.index === chosen,
        onKeyDown: (event: KeyboardEvent) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onChoose(place.index); } } }
      : {};
    return <span key={k} {...first} className={styles.place} data-category={place.category} data-same={piece.same || undefined}
      data-chosen={place.index === chosen || undefined} onClick={() => onChoose(place.index)}>
      {piece.first && <sup aria-label={`${t.sources} ${place.number}`}>{place.number}</sup>}{piece.text}</span>;
  })}</p>)}</>;
});

const keyOf = ({ sourceId, start, end }: Place) => `${sourceId}:${start}-${end}`;

function Head({ report, share, left, sources, count, action, onSource, changed }: {
  report: Report; share: SimilarityDone["share"]; left: number; sources: readonly NumberedSource[]; count: number; action: ReactNode; onSource: (id: string) => void;
  /** What differs under the chosen settings; null with the usual ones, of the assignment or the default. */
  changed: { readonly usual: string; readonly text: string; readonly back: string; readonly reset: () => void } | null;
}) {
  const counted = sources.filter(({ words }) => words > 0);
  return <div className={styles.head}>
    <p className={styles.share}><strong data-similarity-share="">{t.share(share.percent)}</strong> <span>{t.shareLabel}</span></p>
    <div className={styles.facts}>
      <p>{t.shareWords(share.matchedWords, report.countedWords)}. {t.summary(count, sources.length)}.</p>
      {changed !== null && <div className={styles.changed} data-similarity-changed="">
        <p role="status"><strong>{changed.usual}</strong> {changed.text}</p>
        <button type="button" className={styles.act} onClick={changed.reset}>{changed.back}</button>
      </div>}
      {left > 0 && changed === null && <p data-similarity-before="">{t.before(report.percent, left)}</p>}
      {counted.length > 0 && <div className={styles.bar} role="group" aria-label={t.bySource}>{counted.map((source) =>
        <button key={source.id} type="button" style={{ width: `${source.percent}%` }} onClick={() => onSource(source.id)}
          aria-label={`${source.number}. ${source.title}: ${t.sourceFacts(source.percent, source.places)}`} title={`${source.title}: ${t.share(source.percent)}`}>{source.number}</button>)}</div>}
      <p className={styles.quiet}>{t.checkedAt(report.checkedAt)}. {t.internet(report.internet)}</p>
    </div>
    <div className={styles.actions}>
      <button type="button" className={styles.act} onClick={() => window.print()}>{t.print}</button>
      {action}
    </div>
  </div>;
}

function Chosen({ place, source, documentId, report, counted, children }: {
  place: Place; source: NumberedSource; documentId: string; report: Report; counted: boolean; children: ReactNode;
}) {
  const kind = t.categories[place.category];
  const address = sourceAddress(source.url);
  const excerpt = place.source;
  return <>
    <p className={styles.kind} data-category={place.category}><strong>{kind.name}</strong></p>
    <h2><span className={styles.number}>{source.number}</span>{source.title}</h2>
    <p className={styles.quiet}>{[source.author, source.year, excerpt?.page ? t.page(excerpt.page) : null, t.words(place.words)].filter(Boolean).join(", ")}</p>
    <dl className={styles.pair}>
      <div><dt>{t.inWork}</dt><dd>{/* The same words are marked in both, so the eye finds the changed ones. */}
        <Passage all={parts(report.text.slice(place.start, place.end), place.same.length > 0 ? place.same : [place], place.start)} /></dd></div>
      <div data-source=""><dt>{t.inSource}</dt><dd>{excerpt === null ? t.noPassage : <>
        <span className={styles.around}>{excerpt.before}</span><Passage all={parts(excerpt.text, excerpt.same)} /><span className={styles.around}>{excerpt.after}</span></>}</dd></div>
    </dl>
    <Why text={report.text} place={place} counted={counted} />
    <Fix place={place} source={source} />
    {place.copy !== null && <p><a className={styles.open} href={similarityCopyHref(documentId, source.id, place.copy)} target="_blank" rel="noopener">{t.openCopy}<New /></a></p>}
    <p className={styles.quiet}>{place.copy !== null && `${t.openCopyHint} `}{address !== null && <a href={address} target="_blank" rel="noopener noreferrer">{t.address}<New /></a>}</p>
    {children}
  </>;
}

type Retraction = NonNullable<NonNullable<Report["references"]>["found"][number]["retraction"]>;
function Notice({ notice: { kind, date, url } }: { notice: Retraction }) {
  const address = url === null ? null : sourceAddress(url);
  return <p data-retraction={kind}><strong>{t.retracted(kind, date)}</strong>
    {address !== null && <>{" "}<a href={address} target="_blank" rel="noopener noreferrer">{t.notice}<New /></a></>}</p>;
}

/** The works of the bibliography found in the list of works. How many are not there is said, never which: the list is not complete. */
function References({ references: { entries, found, foreign } }: { references: NonNullable<Report["references"]> }) {
  return <section className={styles.references} aria-labelledby="podudarnost-literatura" data-similarity-references="">
    <h2 id="podudarnost-literatura">{foreign === "off" ? t.references : t.referencesForeign}</h2>
    <p>{t.referencesFound(found.length, entries)}</p>
    {found.length > 0 && <ul>{found.map((work, i) => {
      const address = sourceAddress(work.url);
      return <li key={i}>{address === null ? work.title : <a href={address} target="_blank" rel="noopener noreferrer">{work.title}<New /></a>}
        <small>{[work.author, work.year].filter(Boolean).join(", ")}</small>
        {work.retraction && <Notice notice={work.retraction} />}
        {work.otherYear && work.year !== null && <small data-other-year="">{t.otherYear(work.year)}</small>}</li>;
    })}</ul>}
    {foreign === "running" && <p>{t.referencesRunning}</p>}
    {foreign === "partial" && <p>{t.referencesPartial}</p>}
    <p className={styles.quiet}>{foreign === "off" ? t.referencesNote : t.referencesForeignNote}</p>
  </section>;
}

/** What a teacher may do with a source; the answer arrives after the report is read again. */
export type SourceActions = {
  readonly exclude: (sourceId: string, reason: SimilarityExclusionReason, text: string) => Promise<ActionOutcome>;
  readonly restore: (exclusionId: string, text: string) => Promise<ActionOutcome>;
};
type Done = "excluded" | "restored" | "conflict";

export default function SimilarityReport({ report, exclusions, share, settings: set, documentId, actions = null, action = null }: Pick<SimilarityDone, "report" | "exclusions" | "share" | "settings"> & {
  documentId: string; actions?: SourceActions | null; action?: ReactNode;
}) {
  const { sources, places } = useMemo(() => numbered(report), [report]);
  const excluded = useMemo(() => excludedNow(exclusions), [exclusions]);
  const searching = report.internet?.running === true;
  // Nothing is chosen while the first result is still being completed.
  const [chosenSettings, setSettings] = useState<Settings | null>(null);
  const base = useMemo(() => fromAssignment(set), [set]);
  const own = !sameSettings(base, DEFAULT);
  const settings = searching ? base : chosenSettings ?? base;
  const result = useMemo(() => {
    const ask = calculator(report, sources, places, share, excluded);
    const known = new Map<string, ReturnType<typeof ask>>();
    return (one: Settings) => {
      const key = JSON.stringify(one);
      return known.get(key) ?? known.set(key, ask(one)).get(key)!;
    };
  }, [report, sources, places, share, excluded]);
  const current = result(settings);
  const changedNow = !sameSettings(settings, base);
  const counted = useMemo(() => current.sources.filter(({ id }) => !excluded.has(id)), [current, excluded]);
  const kinds = useMemo(() => (["paper", "web"] satisfies SourceKind[]).filter((kind) => sources.some(({ url }) => sourceKind(url) === kind)), [sources]);
  const summary = useRef<HTMLElement>(null);
  // Said here, above what changes, and focused: the control that sent the action is gone after the new reading.
  const [done, setDone] = useState<Done | null>(null);
  const notice = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (done !== null) notice.current?.focus(); }, [done]);
  const [filter, setFilter] = useState<Filter>(EVERYTHING);
  // By its place, not its number: the last result may have more places than the first one the reader began with.
  const [picked, setPicked] = useState<string | null>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const visible = useMemo(() => shown(current.places, filter, excluded), [current, filter, excluded]);
  // A place the filter hides is no longer chosen; the first visible one takes its place, so the panel is never empty.
  const chosen = visible.find((place) => keyOf(place) === picked) ?? visible[0] ?? null;
  const chosenIndex = chosen?.index ?? null;
  const lines = useMemo(() => paragraphs(report, visible, chosenIndex), [report, visible, chosenIndex]);
  const jump = useRef(false);
  const choose = useCallback((index: number, move: boolean) => {
    const place = places.find((one) => one.index === index);
    if (place === undefined) return;
    jump.current = move;
    setPicked(keyOf(place));
  }, [places]);
  const chooseHere = useCallback((index: number) => choose(index, false), [choose]);
  useEffect(() => {
    if (!jump.current || chosenIndex === null) return;
    jump.current = false;
    sheet.current?.querySelector(`#mjesto-${chosenIndex}`)?.scrollIntoView?.({ block: "center", behavior: "smooth" });
  }, [chosenIndex, picked]);
  const go = (by: 1 | -1) => { const next = step(visible, chosenIndex, by); if (next !== null) choose(next.index, true); };
  const onlySource = (id: string) => {
    const same = filter.sourceId === id;
    setFilter({ ...EVERYTHING, sourceId: same ? null : id });
    const first = current.places.find(({ sourceId }) => sourceId === id);
    if (!same && first !== undefined) choose(first.index, true);
  };
  const countOf = (category: Filter["category"]) => shown(current.places, { ...filter, category }, excluded).length;
  // A choice of places made under other settings may show nothing under these.
  const change = (next: Settings) => { setSettings(next); setFilter(EVERYTHING); };
  const reset = () => { change(base); summary.current?.focus(); };
  const showAll = () => { setFilter(EVERYTHING); setSettings(DEFAULT); };
  const said = async (sent: Promise<ActionOutcome>, ok: Done) => {
    setDone(null);
    const outcome = await sent;
    if (outcome === "ok" || outcome === "conflict") { setFilter(EVERYTHING); setDone(outcome === "ok" ? ok : "conflict"); }
    return outcome;
  };
  const position = chosen === null ? 0 : visible.indexOf(chosen) + 1;

  const references = report.references !== null && report.references.entries > 0 ? <References references={report.references} /> : null;
  return <div className={styles.report} data-similarity-report="">
    {searching && <p role="status" className={styles.first} data-similarity-first="">{t.firstResult}</p>}
    <Head report={report} share={current} left={excluded.size} sources={counted} count={current.places.filter(({ sourceId }) => !excluded.has(sourceId)).length} action={action} onSource={onlySource}
      changed={changedNow ? { usual: (own ? t.settings.usualAssignment : t.settings.usual)(t.share(result(base).percent)),
        text: changes(settings) || t.settings.none, back: own ? t.settings.resetAssignment : t.settings.reset, reset } : null} />
    {done !== null && <p ref={notice} tabIndex={-1} role="status" className={styles.done} data-similarity-notice={done}>
      {done === "excluded" ? t.excludedDone(current.percent) : done === "restored" ? t.restoredDone(current.percent) : t.conflict}</p>}
    <AssignmentNote settings={base} />
    <p className={styles.note}>{t.note}</p>
    {places.length > 0 && !searching && <SettingsPanel settings={settings} base={base} result={result} kinds={kinds} categories={places.map(({ category }) => category)} onChange={change} summaryRef={summary} />}
    {places.length === 0 ? <p role="status" className={styles.none}>{searching ? t.emptySoFar : t.empty}</p> : <>
      <div className={styles.tools}>
        <div role="group" aria-label={t.filters} className={styles.filters}>
          {[null, ...CATEGORIES].filter((category) => category === null || category === filter.category || current.places.some((place) => place.category === category)).map((category) =>
            <button key={category ?? "all"} type="button" aria-pressed={filter.category === category} data-category={category ?? undefined}
              title={category === null ? undefined : t.categories[category].about} onClick={() => setFilter({ ...filter, category })}>
              {category === null ? t.all : t.categories[category].name} <span>{countOf(category)}</span></button>)}
        </div>
        <div className={styles.steps}>
          <button type="button" aria-label={t.previous} disabled={visible.length === 0} onClick={() => go(-1)}>←</button>
          <output aria-live="polite">{t.position(position, visible.length)}</output>
          <button type="button" aria-label={t.next} disabled={visible.length === 0} onClick={() => go(1)}>→</button>
        </div>
      </div>
      {/* The whole work as one line; a mark stands where the place is. The text itself has the same places as buttons. */}
      <div className={styles.map} aria-hidden="true" title={t.map}>{visible.map((place) =>
        <span key={place.index} data-category={place.category} data-chosen={place.index === chosenIndex || undefined} onClick={() => choose(place.index, true)}
          style={{ left: `${(100 * place.start) / report.text.length}%`, width: `${(100 * (place.end - place.start)) / report.text.length}%` }} />)}</div>
    </>}
    <First report={report} places={current.places.filter(({ sourceId }) => !excluded.has(sourceId))} chosen={chosenIndex}
      onChoose={(index) => { setFilter(EVERYTHING); choose(index, true); }} />
    <div className={styles.columns}>
      <section aria-label={t.work} className={styles.sheet} ref={sheet} lang="hr"><Text lines={lines} chosen={chosenIndex} onChoose={chooseHere} /></section>
      {places.length === 0 ? references !== null && <div className={styles.side}>{references}</div> : <div className={styles.side}>
        <section aria-label={t.chosen} className={styles.chosen} data-similarity-chosen="">
          {chosen === null ? counted.length === 0 && excluded.size > 0 && !changedNow && filter === EVERYTHING ? <p>{t.allExcluded}</p> : <p>{t.nothingShown} <button type="button" className={styles.act} onClick={showAll}>{t.showAll}</button></p>
            : <Chosen place={chosen} source={sources[chosen.number - 1]!} documentId={documentId} report={report}
              counted={settings.categories.includes(chosen.category) && !excluded.has(chosen.sourceId)}>
              {excluded.has(chosen.sourceId) ? <p className={styles.quiet}>{t.isExcluded}</p> : actions !== null
                && <ExcludeSource key={chosen.sourceId} title={sources[chosen.number - 1]!.title} onExclude={(reason, text) => said(actions.exclude(chosen.sourceId, reason, text), "excluded")} />}
            </Chosen>}
        </section>
        <section className={styles.sources} aria-labelledby="podudarnost-izvori">
          <h2 id="podudarnost-izvori">{t.sources} <span>{counted.length}</span></h2>
          <ol>{counted.map((source) => <li key={source.id} style={at(source.percent)}>
            <button type="button" aria-pressed={filter.sourceId === source.id} title={filter.sourceId === source.id ? t.allSources : t.onlySource} onClick={() => onlySource(source.id)}>
              <span className={styles.number}>{source.number}</span>
              <span className={styles.name}>{source.title}<small>{[source.author, source.year, source.readAt === null ? null : t.read(source.readAt)].filter(Boolean).join(", ")}</small></span>
              <span className={styles.part}>{t.share(source.percent)}</span>
            </button></li>)}</ol>
          <p className={styles.quiet}>{t.filterNote}{report.notCompared.length > 0 && ` ${t.notCompared}`}</p>
        </section>
        <ExcludedSources exclusions={exclusions} chosen={filter.sourceId} onSource={onlySource}
          onRestore={actions === null ? null : (id, text) => said(actions.restore(id, text), "restored")} />
        {references}
      </div>}
    </div>
  </div>;
}
