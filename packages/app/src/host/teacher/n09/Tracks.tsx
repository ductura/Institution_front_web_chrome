import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TrackRow } from "./TrackRow";
import { trackWords } from "./trackWords";
import { sentenceTrail } from "./sentence-history";
import { displayMessages as d } from "./display.messages.hr";
import type { Histories } from "./video";
import type { SessionSpan } from "./model";
import styles from "./Tracks.module.css";

type Props = {
  /** The switch to the chapters, where the work has them. */
  tabs?: ReactNode;
  spans: readonly SessionSpan[];
  histories: Histories;
  current: number;
  session: number | null;
  blocked: boolean;
  expanded: boolean;
  onPick: (index: number) => void;
  onExpand: () => void;
  onLocalPlay: () => void;
  onOpen: (from: HTMLElement, number: number, change?: number) => void;
};

export function Tracks({ tabs, spans, histories, current, session, blocked, expanded, onPick, onExpand, onLocalPlay, onOpen }: Props) {
  const rows = useMemo(() => spans.map(span => {
    const words = trackWords(histories, span.first, span.last);
    return { ...span, words, start: words.findIndex(w => !w.gap), count: words.filter(w => !w.gap).length };
  }), [spans, histories]);
  const [sentencePlaying, runSentence] = useState(false);
  const [selected, select] = useState(session);
  const [positions, setPositions] = useState<Record<number, number>>({});
  const [running, play] = useState(false);
  const [history, showHistory] = useState(false);
  const [revision, setRevision] = useState<number | null>(null);
  const [speed, setSpeed] = useState(1);
  const motion = useRef<((value: number) => void) | null>(null);
  const fraction = useRef(0);
  const setProgress = (value: number) => {
    fraction.current = value;
    motion.current?.(value);
  };
  const row = rows.find(r => r.number === selected) ?? rows[0]!;
  const { number, words } = row;
  const index = positions[number] ?? row.start;
  const word = words[index];
  const source = word?.source;
  const trail = useMemo(() => history && source ? sentenceTrail(source.history, source.at, source.text, source.range) : null, [history, source]);

  useLayoutEffect(() => { setRevision(null); runSentence(false); }, [source, history]);
  useEffect(() => {
    if (!sentencePlaying || !trail || revision === null || blocked) return;
    if (revision >= trail.steps.length - 1) { runSentence(false); return; }
    const timer = window.setTimeout(() => setRevision(revision + 1), 620 / speed);
    return () => window.clearTimeout(timer);
  }, [sentencePlaying, trail, revision, blocked, speed]);

  // A single recorded change has two real states, before and after.
  const beforeOnly = revision === -1 && trail?.steps.length === 1;
  const action = sentencePlaying ? "Pauziraj povijest" : revision !== null && trail && revision < trail.steps.length - 1 ? "Nastavi povijest" : "Reproduciraj povijest";
  const step = trail?.steps[beforeOnly ? 0 : revision ?? trail.steps.length - 1];
  function seek(id: number, i: number) {
    runSentence(false);
    const pickedWord = rows.find(r => r.number === id)?.words[i];
    if (expanded && pickedWord && !pickedWord.gap) onPick(pickedWord.change);
    select(id);
    setPositions(prior => ({ ...prior, [id]: i }));
    setProgress(0);
    play(false);
  }

  // A return from the sheet follows its session. Many words can share one paste,
  // so retain the clicked word if the reader did not move to a different edit.
  useEffect(() => {
    if (blocked) { runSentence(false); play(false); return; }
    const target = rows.find(r => r.number === session);
    if (!target) return;
    select(target.number);
    setPositions(previous => {
      const cursor = previous[target.number] ?? -1;
      if (target.words[cursor]?.change === current || current === 0 && cursor === target.start) return previous;
      const best = target.words.reduce((i, w, j) => !w.gap && w.change <= current &&
        (i < 0 || target.words[i]!.change < w.change) ? j : i, -1);
      return { ...previous, [target.number]: best < 0 ? target.start : best };
    });
    setProgress(0);
  }, [session, current, blocked, rows]);

  useEffect(() => {
    const pause = () => { if (document.hidden) { play(false); runSentence(false); } };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, []);
  // Reading speed is independent of the recorded sequence and the full player.
  useLayoutEffect(() => {
    if (!running || blocked || !word || word.gap) return;
    const duration = (190 + Math.min(word.text.length, 12) * 33 + (/[?.!]$/u.test(word.text) ? 400 : 0)) / speed;
    const start = performance.now() - fraction.current * duration;
    let id: number;
    function frame(now: number) {
      const value = Math.max(0, (now - start) / duration);
      if (value < 1) {
        setProgress(value);
        id = requestAnimationFrame(frame);
        return;
      }
      const next = words[index + 1];
      if (!next || next.gap) { setProgress(1); play(false); return; }
      // Hold the old endpoint until React commits the following word.
      setProgress(1);
      fraction.current = 0;
      setPositions(prior => ({ ...prior, [number]: index + 1 }));
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [running, blocked, word, number, words, index, speed]);

  function toggle(r: typeof row) {
    if (r === row && running) { play(false); return; }
    if (r !== row) seek(r.number, positions[r.number] ?? r.start);
    else if (fraction.current === 1) {
      const next = words.findIndex((w, j) => j > index && !w.gap);
      seek(number, next < 0 ? row.start : next);
    }
    runSentence(false);
    onLocalPlay();
    play(true);
  }

  const before = useMemo(() => words.findLastIndex((w,j) => j < index && !w.gap), [words,index]);
  const after = useMemo(() => words.findIndex((w,j) => j > index && !w.gap), [words,index]);
  const ordinal = useMemo(() => words.slice(0,index + 1).filter(w => !w.gap).length, [words,index]);
  return <section className={styles.folio} data-tracks="" data-reading={running ? "" : undefined} aria-label="Sesije pisanja">
    <div className={styles.head}><h2>Sesije pisanja</h2>
      <button type="button" className={styles.minor} aria-controls="rp-details" aria-expanded={expanded} onClick={() => {
        play(false);
        runSentence(false);
        if (!expanded) {
          select(rows[0]!.number);
          setPositions({});
          setProgress(0);
          showHistory(false);
        }
        onExpand();
      }}>
        {expanded ? "Sakrij promjene" : "Istraži promjene"}
      </button>
      {tabs}
    </div>
    <div className={styles.tracks}>
      {rows.map((r, order) => r.start < 0
        ? <button key={r.number} type="button" className={styles.empty} onClick={e => onOpen(e.currentTarget, r.number)}>
          Sesija {r.number}, otvori zapis bez unesenih riječi</button>
        : <TrackRow defer={rows.length > 30} key={r.number} number={r.number} order={order} date={r.startedAt} words={r.words} active={r === row}
          index={positions[r.number] ?? r.start} motion={motion} playing={r === row && running}
          onSeek={j => seek(r.number, j)} onToggle={() => toggle(r)} />)}
    </div>
    {word && <div className={styles.transport}>
      <div className={styles.position}><b>Sesija {number}</b><span>Riječ {ordinal} od {row.count}</span></div>
      <div className={styles.shift}>
        <button type="button" disabled={before < 0} aria-label="Prethodna riječ" onClick={() => seek(number, before)}><i className={styles.prev}/></button>
        <button type="button" className={styles.mainPlay} aria-label={running ? "Pauziraj čitanje" : "Pokreni čitanje"} aria-pressed={running} onClick={() => toggle(row)}><i/></button>
        <button type="button" disabled={after < 0} aria-label="Sljedeća riječ" onClick={() => seek(number, after)}><i className={styles.skip}/></button>
        <select aria-label="Brzina čitanja" value={speed} onChange={e => setSpeed(Number(e.target.value))}>
          {[0.5, 1, 1.5, 2].map(v => <option key={v} value={v}>{String(v).replace(".", ",")}×</option>)}
        </select>
      </div>
      <div className={styles.action}>
        <button type="button" className={styles.minor} aria-expanded={history} onClick={() => { play(false); showHistory(!history); }}>
          {history ? "Zatvori povijest" : "Povijest rečenice"}
        </button>
        <button type="button" className={styles.launch} title="Otvori izvornu promjenu" onClick={e => onOpen(e.currentTarget, number, word.change)}>Otvori od riječi</button>
      </div>
    </div>}
    {trail && <div className={styles.history} data-sentence-history="">
      <div className={styles.historyTop}>
        <h3>Sesija {number}, povijest rečenice</h3>
        {trail.steps.length > 0 && <small>{beforeOnly ? d.sentenceBefore : ((revision ?? trail.steps.length - 1) + 1) + " / " + trail.steps.length}</small>}
      </div>
      <div className={styles.historyControls}>
      {trail.steps.length > 0 && <button type="button" className={styles.sentencePlay} aria-label={action} title={action} aria-pressed={sentencePlaying}
        onClick={() => {
          play(false);
          onLocalPlay();
          if (!sentencePlaying && (revision === null || revision >= trail.steps.length - 1)) setRevision(trail.steps.length === 1 ? -1 : 0);
          runSentence(!sentencePlaying);
        }}>
        <i aria-hidden="true" />
      </button>}
      {trail.steps.length > 1 && <input type="range" min={0} max={trail.steps.length - 1}
        style={{ "--fraction": Math.min(1, Math.max(0, (revision ?? trail.steps.length - 1) / (trail.steps.length - 1))) } as React.CSSProperties}
        aria-label={d.sentenceSlider} value={revision ?? trail.steps.length - 1}
        onChange={e => { runSentence(false); setRevision(Number(e.target.value)); }} />}
      {trail.steps.length === 1 && <span className={styles.single}>{d.paragraphChange(trail.steps[0]!.entry.index)}</span>}
      </div>
      {trail.partial && <p>{d.sentencePartial}</p>}
      {!trail.steps.length && <p>{d.sentenceEmpty}</p>}
      {step && <div className={styles.sentenceFrame}>
        <p>{beforeOnly ? step.before || "—" : <>{step.before && <del>{step.before}</del>}{step.after}</>}</p>
        {trail.steps.length > 1 && <small>{d.paragraphChange(step.entry.index)}</small>}
      </div>}
    </div>}
    <p className={styles.info}>Odaberi riječ ili povuci tekst. Brzina čitanja je ogledna. Više riječi može pripadati istoj izmjeni.</p>
  </section>;
}
