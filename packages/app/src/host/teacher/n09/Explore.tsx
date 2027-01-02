import { CloseButton } from "@ductura/ui";
import { useCallback, useLayoutEffect, useEffect, useMemo, useRef, useState } from "react";
import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { changedParts, type TextEdit } from "./changed-parts";
import type { Bookmarks } from "./bookmarks";
import { changeTexts, excerpt, groupChanges, groupIndexAt, type ChangeGroup, type PinKind } from "./panel-model";
import { groupTitle } from "./PanelChanges";
import { HiddenCount } from "./HiddenCount";
import { hiddenChanges, type Condition } from "./hidden-changes";
import { hiddenMessages as hm } from "./hidden.messages.hr";
import { ReviewAnchors, type AnchorView } from "./ReviewAnchors";
import { TextChanges } from "./TextChanges";
import { MomentContext } from "./MomentContext";
import { panelMessages as pm } from "./panel.messages.hr";
import type { SessionSpan } from "./model";
import type { Histories } from "./video";
import { lateSegments, type FinishedWork } from "./event-facts";
import { rowLevels } from "./made/session-panel";
import { eventMessages } from "./event.messages.hr";
import { Arrival, EventFacts } from "./EventFacts";
import { StepExplanation, useSavedExplanations } from "./StepExplanation";
import { normalizeQuery, snippet, type SearchHit, type SearchIndex } from "./search";
import { LayerFilter, layerLabel, type FilterLayer } from "./LayerFilter";
import { keepLayers, keptLayers } from "./layer-choice";
import { MomentSources } from "./MomentSources";
import { hasLayer } from "./replay-layers";
import { exploreCsv } from "./explore-csv";
import { downloadBlob } from "@/components/editor/EarlierDraft";
import css from "./Explore.module.css";

type Props = {
  anchors?: AnchorView | undefined;
  changes: readonly ReplayPlayerChange[];
  histories: Histories;
  gaps: readonly { beforeIndex: number }[];
  spans: readonly SessionSpan[];
  bookmarks: Bookmarks;
  initial: number;
  searchIndex: SearchIndex;
  work: FinishedWork;
  layerIndex?: Uint8Array | undefined;
  cursor: { index: number } | null;
  onSelection: (step: number) => void;
  onClose: () => void;
  onOpen: (button: HTMLElement, step: number) => void;
};

const kinds: PinKind[] = ["type", "delete", "replace", "paste", "studio", "format"];
const batch = 30;
const receiptBatch = 5;

function LateReceipts({ items, onPick }: { items: ReturnType<typeof lateSegments>; onPick: (index: number) => void }) {
  const [offset, setOffset] = useState(0);
  const start = offset < items.length ? offset : 0;
  const end = Math.min(start + receiptBatch, items.length);
  return <details className={css.more}>
    <summary>{eventMessages.lateTitle}</summary>
    <p>{eventMessages.lateScope}</p>
    <p>{eventMessages.lateTimes}</p>
    <ol key={start} className={css.around} aria-label={eventMessages.lateTitle}>
      {items.slice(start, end).map(({ index, segment, arrival }) => <li key={segment}>
        <button type="button" onClick={() => onPick(index)}>
          <strong>{eventMessages.lateStep(index, segment + 1)}</strong>
          <span><Arrival arrival={arrival} /></span>
        </button>
      </li>)}
    </ol>
    {items.length > receiptBatch && <div className={css.pages}>
      <button type="button" aria-disabled={!start} onClick={() => start && setOffset(start - receiptBatch)}>{eventMessages.latePrevious}</button>
      <span role="status">{start + 1}–{end} / {items.length}</span>
      <button type="button" aria-disabled={end === items.length} onClick={() => end < items.length && setOffset(end)}>{eventMessages.lateNext}</button>
    </div>}
  </details>;
}

function passage(edit: TextEdit, after: boolean) {
  const before = edit.before ?? "", next = edit.after ?? "";
  const text = after ? next : before;
  const delta = after ? edit.inserted : edit.removed;
  if (!text) return "—";
  if (!delta) return text;
  let start = 0;
  while (start < before.length - edit.removed.length && before[start] === next[start]) start++;
  if (start && /[\uD800-\uDBFF]/.test(next[start - 1]!)) start--;
  // Do not infer a position when the recorded edit cannot reconstruct the paragraph.
  if (before.slice(start, start + edit.removed.length) !== edit.removed ||
      before.slice(0, start) + edit.inserted + before.slice(start + edit.removed.length) !== next) return text;
  return <>{text.slice(0, start)}{after ? <ins>{delta}</ins> : <del>{delta}</del>}{text.slice(start + delta.length)}</>;
}

type View = {
  query: string;
  session: string;
  kind: string;
  marked: boolean;
  selected: readonly FilterLayer[];
  chosen: number;
  external: number | null;
};
type Edit = "typing" | "sliding";
const filtersOff = { selected: [] as FilterLayer[], query: "", session: "", kind: "", marked: false, external: null };

// R-185. ReplayPage keys the player by document and scope. Closing Explore or
// switching work discards this history, including any text entered in search.
// Only the chosen layers stay for the visit (R-74).
function useViewHistory(initial: number, notes: boolean, layered: boolean) {
  const [history, setHistory] = useState<{ views: View[]; at: number; edit?: Edit }>(() => ({
    views: [{ ...filtersOff, selected: layered ? keptLayers().filter(layer => notes || layer !== "note") : [], chosen: initial }], at: 0,
  }));
  const { views, at } = history;
  const selected = views[at]!.selected;
  const kept = useRef(selected);
  useEffect(() => {
    if (kept.current === selected) return;
    kept.current = selected;
    keepLayers(selected);
  }, [selected]);
  // The explanations are read after Explore opens, so their kept layer joins once they are here.
  const [awaitsNotes, setAwaitsNotes] = useState(layered && !notes);
  if (notes && awaitsNotes) {
    setAwaitsNotes(false);
    if (keptLayers().includes("note")) setHistory(h => ({ ...h, views: h.views.map(v => ({ ...v, selected: [...v.selected, "note"] })) }));
  }
  // Do not retain visits narrowed by now-inaccessible explanations.
  if (!notes && views.some(v => v.selected.includes("note"))) {
    setHistory({ views: [{ ...filtersOff, chosen: initial }], at: 0 });
  }
  const visit = (patch: Partial<View>, mode?: Edit | "follow") => {
    setHistory(previous => {
      const current = previous.views[previous.at]!;
      const next = { ...current, ...patch };
      if (current.query === next.query && current.kind === next.kind && current.session === next.session &&
          current.selected === next.selected && current.marked === next.marked && current.chosen === next.chosen && current.external === next.external) return previous;
      // The player can move on its own. Follow it without adding entries or losing the way forward.
      if (mode === "follow") return { views: previous.views.map((v, i) => i === previous.at ? next : v), at: previous.at };
      const merge = mode !== undefined && mode === previous.edit;
      const recent = previous.views.slice(0, previous.at + (merge ? 0 : 1)).slice(-49);
      return { views: [...recent, next], at: recent.length, edit: mode };
    });
  };
  const endEdit = () => setHistory(h => h.edit ? { views: h.views, at: h.at } : h);
  const move = (delta: number) => setHistory(h => h.views[h.at + delta] ? { views: h.views, at: h.at + delta } : h);
  return { view: views[at]!, visit, endEdit, move, back: at > 0, forward: at < views.length - 1 };
}

export function Explore({ anchors, changes, histories, gaps, spans, bookmarks, initial, cursor, searchIndex, work, onSelection, onClose, onOpen, layerIndex }: Props) {
  const texts = useMemo(() => changeTexts(histories), [histories]);
  const receipts = useMemo(() => lateSegments(changes), [changes]);
  const groups = useMemo(() => groupChanges(changes, texts, spans), [changes, texts, spans]);
  const explained = useSavedExplanations();
  const { view, visit, endEdit, move, back, forward } = useViewHistory(initial, explained !== null, layerIndex !== undefined);
  const { query, session, kind, marked, chosen, external, selected } = view;
  const needle = normalizeQuery(query);
  const matches = useMemo(() => {
    const byStep = new Map<number, SearchHit>();
    if (!needle) return byStep;
    for (const hit of searchIndex.search(needle, Infinity).hits) {
      if (byStep.has(hit.index)) continue;
      byStep.set(hit.index, hit);
    }
    return byStep;
  }, [needle, searchIndex]);
  const preview = (group: ChangeGroup) => {
    const hit = matches.get(group.first);
    if (!hit) return excerpt(group.inserted || group.removed, 74);
    const part = snippet(hit);
    return (part.cutBefore ? "…" : "") + part.before + part.match + part.after + (part.cutAfter ? "…" : "");
  };
  // The list, the count of what it leaves out and the number beside each filter read the same conditions.
  const conditionsFor = useCallback((session: string, kind: string, selected: readonly FilterLayer[]) => {
    const active: Condition[] = [];
    if (session) active.push({ reason: hm.session, keeps: g => String(g.session) === session });
    if (kind) active.push({ reason: hm.kind, keeps: g => g.kind === kind });
    if (needle && matches.size) active.push({ reason: hm.query, keeps: (_, index) => matches.has(index) });
    else if (needle) {
      // `keeps` runs for every single change, so each title is compared once. The set holds titles, not groups:
      // the list also asks about copies of a group.
      const named = new Set(groups.map(groupTitle).filter(t => normalizeQuery(t).includes(needle)));
      active.push({ reason: hm.query, keeps: g => named.has(groupTitle(g)) });
    }
    if (marked) active.push({ reason: hm.marked, keeps: (_, index) => bookmarks.items.includes(index) });
    for (const layer of selected) active.push({
      reason: `Bez sloja „${layerLabel[layer]}”`,
      keeps: (_, index) => layer === "note" ? explained?.(index) === true : hasLayer(layerIndex?.[index] ?? 0, layer),
    });
    return active;
  }, [groups, needle, matches, marked, bookmarks.items, layerIndex, explained]);
  const conditions = useMemo(() => conditionsFor(session, kind, selected), [conditionsFor, session, kind, selected]);
  const hidden = useMemo(() => hiddenChanges(groups, conditions), [groups, conditions]);
  const exact = useCallback((index: number) => {
    const group = groups[groupIndexAt(groups, index)];
    return group ? [{ ...group, inserted: "", removed: "", ...texts.get(index), first: index, last: index }] : [];
  }, [groups, texts]);
  const single = useMemo(() => changes.flatMap(change => exact(change.index)), [changes, exact]);
  // A word can span several keystrokes. The shared index knows the exact
  // change that completed it or removed it, even within a long typing group.
  // A group can include both matching and non-matching changes. Do not
  // show its neighbours or carry their text into an individual search hit.
  const hits = useMemo(() => marked ? bookmarks.items.flatMap(exact)
    : needle && matches.size ? Array.from(matches.keys()).flatMap(exact) : null, [marked, bookmarks.items, needle, matches, exact]);
  const rowsFor = useCallback((session: string, kind: string, selected: readonly FilterLayer[]) => {
    const active = conditionsFor(session, kind, selected);
    return (hits ?? (selected.length ? single : groups)).filter(g => active.every(c => c.keeps(g, g.first)));
  }, [conditionsFor, hits, single, groups]);
  const filtered = useMemo(() => rowsFor(session, kind, selected), [rowsFor, session, kind, selected]);
  // PL-3R24: beside each choice, how many rows the list holds with it, the other filters as they are.
  const counts = useMemo(() => ({
    session: new Map(["", ...spans.map(s => String(s.number))].map(s => [s, rowsFor(s, kind, selected).length])),
    kind: new Map(["", ...kinds].map(k => [k, rowsFor(session, k, selected).length])),
    layer: new Map((Object.keys(layerLabel) as FilterLayer[]).map(layer =>
      [layer, rowsFor(session, kind, selected.includes(layer) ? selected : [...selected, layer]).length])),
  }), [rowsFor, spans, session, kind, selected]);
  const seen = useRef(cursor);
  const viewAtChange = (index: number) => groupIndexAt(filtered, index) < 0
    ? { external: index } : { chosen: index, external: null };
  useLayoutEffect(() => {
    if (!cursor || cursor === seen.current) return;
    seen.current = cursor;
    visit(viewAtChange(cursor.index), "follow");
  });
  const pick = (index: number) => visit({ chosen: index, external: null });
  const go = (index: number) => visit(viewAtChange(index));
  const outside = external === null ? undefined : groups[groupIndexAt(groups, external)];
  const position = groupIndexAt(filtered, chosen);
  const current = outside ?? filtered[Math.max(0, position)];
  const step = outside ? external! : position < 0 ? current?.last ?? 0 : chosen;
  useLayoutEffect(() => { if (step > 0) onSelection(step); }, [step, onSelection]);
  const offset = Math.floor(Math.max(0, position) / batch) * batch;
  const active = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const item = active.current, list = item?.parentElement;
    if (!item || !list) return;
    const rect = item.getBoundingClientRect(), box = list.getBoundingClientRect();
    if (rect.top < box.top || rect.bottom > box.bottom) list.scrollTop += rect.top - box.top - (box.height - rect.height) / 2;
  }, [current, offset]);
  // An exact hit or bookmark narrows the match, but the adjacent steps remain reachable.
  const range = groups[groupIndexAt(groups, step)];
  const change = changes.find(c => c.index === step);
  const edits = useMemo(() => (change?.blockIds ?? []).flatMap(id => {
    const e = histories.get(id)?.find(entry => entry.entry === "change" && entry.index === step);
    return e?.entry === "change" ? [e] : [];
  }), [change, histories, step]);
  const parts = useMemo(() => edits.flatMap(changedParts), [edits]);
  const plain = edits.some(e => e.before !== e.after);
  const diff = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = diff.current;
    if (!box) return;
    const target = box.querySelector("ins, del");
    box.scrollTop = target ? target.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop - box.clientHeight / 2 : 0;
  }, [step, current]);
  const filter = (patch: Partial<View>, edit?: Edit) => visit({ chosen: step || chosen, external: null, ...patch }, edit);
  const evidence = (group: ChangeGroup) => {
    const levels = rowLevels(changes, group);
    return levels !== null && <span className={css.evidence} data-evidence={typeof levels === "string" ? levels : undefined}>{eventMessages.level(levels)}</span>;
  };
  return <section className={css.explore} aria-labelledby="rp-explore-title" data-explore="">
    <div className={css.heading}>
      <h2 id="rp-explore-title" tabIndex={-1}>Pregled promjena</h2>
      <div className={css.actions}><button type="button" aria-pressed={marked} onClick={() => visit({ external: null, marked: !marked })}>{pm.tabBookmarks} ({bookmarks.items.length})</button>
        <CloseButton type="button" onClick={onClose} aria-label="Zatvori pregled" /></div>
    </div>
    {(back || forward) && <div className={css.actions} role="group" aria-label="Povijest pogleda">
      <button type="button" aria-disabled={!back} onClick={() => move(-1)}>Prethodni pogled</button>
      <button type="button" aria-disabled={!forward} onClick={() => move(1)}>Sljedeći pogled</button>
    </div>}
    <div className={css.filters}>
      <input type="search" aria-label="Pretraži promjene" placeholder="Pretraži uneseni ili obrisani tekst" value={query} onBlur={endEdit} onChange={e => filter({ query: e.target.value }, "typing")} />
      <select aria-label="Filtriraj po sesiji" value={session} onChange={e => filter({ session: e.target.value })}>
        <option value="">{pm.counted("Sve sesije", counts.session.get("")!)}</option>
        {spans.map(s => <option value={s.number} key={s.number}>{pm.counted(pm.session(s.number), counts.session.get(String(s.number))!)}</option>)}
      </select>
      <select aria-label="Vrsta promjene" value={kind} onChange={e => filter({ kind: e.target.value })}>
        <option value="">{pm.counted("Sve promjene", counts.kind.get("")!)}</option>
        {/* The filter holds typed and other added text together, so its name claims neither. */}
        {kinds.map(k => <option value={k} key={k}>{pm.counted(k === "type" ? pm.kindAdded : groupTitle({ kind: k }), counts.kind.get(k)!)}</option>)}
      </select>
    </div>
    {layerIndex && <LayerFilter counts={counts.layer} notes={explained !== null} selected={selected} onChange={next => filter({ selected: next })} />}
    <HiddenCount result={hidden} />
    {filtered.length > 0 && <button type="button" className={css.csv}
      onClick={() => downloadBlob(new Blob([exploreCsv(filtered)], { type: "text/csv;charset=utf-8" }), pm.csvFile)}>{pm.csvDownload}</button>}
    {anchors && <ReviewAnchors view={anchors} onPick={go} />}
    {outside && <p role="status">Promjena {step} je izvan odabranih filtara.{" "}
      <button type="button" onClick={() => visit({ external: null })}><u>Vrati rezultate</u></button></p>}
    {!current && <div className={css.empty} role="status">
      <p>{marked && !bookmarks.items.length ? pm.bookmarksEmpty : "Nema promjena za odabrane uvjete."}</p>
      <button type="button" onClick={() => visit(filtersOff)}>Prikaži sve promjene</button>
    </div>}
    {(current || receipts.length > 0) && <div className={css.columns}>
      <div className={css.index}>
        {filtered.length > 0 && <TextChanges changes={changes} groups={filtered} histories={histories} gaps={gaps} onOpen={onOpen} />}
        {receipts.length > 0 && <LateReceipts items={receipts} onPick={go} />}
        {current && <div className={css.list} role="group" aria-label="Rezultati pretrage">
          {filtered.slice(offset, offset + batch).map(g => <button key={g.first} type="button" ref={g === current ? active : null}
            aria-current={g === current ? "true" : undefined} onClick={() => pick(g.last)}>
            <span>{g.session !== null && pm.session(g.session)}<small>{pm.range(g.first, g.last)}</small></span>
            <strong>{groupTitle(g)}</strong>
            <span>{preview(g)}</span>
            {evidence(g)}
          </button>)}
        </div>}
        {filtered.length > batch && <div className={css.pages}>
          <button type="button" disabled={!offset} onClick={() => pick(filtered[offset - batch]!.first)}>Prethodno</button>
          <span>{offset + 1}–{Math.min(filtered.length, offset + batch)} / {filtered.length}</span>
          <button type="button" disabled={offset + batch >= filtered.length} onClick={() => pick(filtered[offset + batch]!.first)}>Sljedeće</button>
        </div>}
      </div>
      {current && <div className={css.paper}>
        <div className={css.heading}>
          <span aria-live="polite">{current.session !== null && pm.session(current.session) + ", "}promjena {step}</span>
          <button type="button" aria-pressed={bookmarks.has(step)} onClick={() => bookmarks.toggle(step)}>
            {bookmarks.has(step) ? pm.removeBookmark : pm.addBookmark}
          </button>
        </div>
        <h3>{groupTitle(current)}</h3>
        <div ref={diff} className={css.diff} tabIndex={0} role="region" aria-label="Usporedba teksta">
          {plain && <>
            <b>{pm.before}</b>
            {edits.map((e, i) => <p key={i}>{passage(e, false)}</p>)}
            <b>{pm.after}</b>
            {edits.map((e, i) => <p key={i}>{passage(e, true)}</p>)}
          </>}
          {parts.map(({ label, removed, inserted }, i) => <div key={i}>
            <b>{label}</b>
            {removed && <p>{eventMessages.removed} <del>{removed}</del></p>}
            {inserted && <p>{eventMessages.added} <ins>{inserted}</ins></p>}
          </div>)}
          {!plain && !parts.length && <p>Za ovu promjenu nema tekstualne razlike. Pogledajte je u radu.</p>}
        </div>
        {range && range.last > range.first && <div className={css.range}>
          <span>{range.first}</span>
          <input aria-label="Promjena unutar skupine" type="range" min={range.first} max={range.last} value={step}
            onBlur={endEdit} onPointerUp={endEdit} onChange={e => visit(viewAtChange(Number(e.target.value)), "sliding")} />
          <span>{range.last}</span>
        </div>}
        {change && layerIndex?.[step] ? <MomentSources change={change} mask={layerIndex[step]} /> : null}
        <MomentContext changes={changes} groups={groups} boundaries={gaps} step={step} title={groupTitle} evidence={evidence} onPick={go} />
        {change && <EventFacts change={change} edits={edits} histories={histories} what={groupTitle(current)} work={work}
          session={current.session === null ? null : pm.session(current.session)} onPick={go} />}
        {change && <StepExplanation step={step} />}
        <button type="button" className={css.open} onClick={e => onOpen(e.currentTarget, step)}>Otvori u reprodukciji</button>
      </div>}
    </div>}
    {marked && current && <p>{pm.bookmarksLead}</p>}
  </section>;
}
