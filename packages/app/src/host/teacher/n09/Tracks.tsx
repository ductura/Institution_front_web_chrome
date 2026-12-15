import { useEffect, useMemo, useRef, useState } from "react";
import { TrackRow } from "./TrackRow";
import { trackWords } from "./trackWords";
import { sentenceTrail } from "./sentence-history";
import { displayMessages as d } from "./display.messages.hr";
import type { Histories } from "./video";
import type { SessionSpan } from "./model";
import styles from "./Tracks.module.css";

type Props = {
  spans: readonly SessionSpan[];
  histories: Histories;
  current: number;
  session: number | null;
  blocked: boolean;
  expanded: boolean;
  onExpand: () => void;
  onOpen: (from: HTMLElement, number: number, change?: number) => void;
};

export function Tracks({ spans, histories, current, session, blocked, expanded, onExpand, onOpen }: Props) {
  const rows = useMemo(() => spans.map(span => {
    const words = trackWords(histories, span.first, span.last);
    return { ...span, words, start: words.findIndex(w => !w.gap), count: words.filter(w => !w.gap).length };
  }), [spans, histories]);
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

  useEffect(() => { setRevision(null); }, [source]);
  const step = trail?.steps[revision ?? trail.steps.length - 1];
  function seek(id: number, i: number) {
    select(id);
    setPositions(prior => ({ ...prior, [id]: i }));
    setProgress(0);
    play(false);
  }

  // A return from the sheet follows its session. Many words can share one paste,
  // so retain the clicked word if the reader did not move to a different edit.
  useEffect(() => {
    if (blocked) { play(false); return; }
    const target = rows.find(r => r.number === session);
    if (!target) return;
    select(target.number);
    setPositions(previous => {
      const cursor = previous[target.number] ?? -1;
      if (target.words[cursor]?.change === current) return previous;
      const best = target.words.reduce((i, w, j) => !w.gap && w.change <= current &&
        (i < 0 || target.words[i]!.change < w.change) ? j : i, -1);
      return { ...previous, [target.number]: best < 0 ? target.start : best };
    });
    setProgress(0);
  }, [session, current, blocked, rows]);

  useEffect(() => {
    const pause = () => { if (document.hidden) play(false); };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, []);
  // Reading speed is independent of the recorded sequence and the full player.
  useEffect(() => {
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
      setPositions(prior => ({ ...prior, [number]: index + 1 }));
      setProgress(0);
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
    play(true);
  }

  const before = useMemo(() => words.findLastIndex((w,j) => j < index && !w.gap), [words,index]);
  const after = useMemo(() => words.findIndex((w,j) => j > index && !w.gap), [words,index]);
  const ordinal = useMemo(() => words.slice(0,index + 1).filter(w => !w.gap).length, [words,index]);
  return <section className={styles.folio} data-tracks="" aria-label="Sesije pisanja">
    <div className={styles.head}><h2>Sesije pisanja</h2>
      <button type="button" className={styles.minor} aria-controls="rp-details" aria-expanded={expanded} onClick={() => { play(false); onExpand(); }}>
        {expanded ? "Sakrij pojedinosti" : "Istraži promjene"}
      </button>
    </div>
    <div className={styles.tracks}>
      {rows.map((r, order) => r.start < 0
        ? <button key={r.number} type="button" className={styles.empty} onClick={e => onOpen(e.currentTarget, r.number)}>
          Sesija {r.number}, otvori zapis bez unesenih riječi</button>
        : <TrackRow key={r.number} number={r.number} order={order} date={r.startedAt} words={r.words} active={r === row}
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
    {trail && <div className={styles.history}>
      <h3>Sesija {number}, povijest rečenice</h3>
      {trail.partial && <p>{d.sentencePartial}</p>}
      {!trail.steps.length && <p>{d.sentenceEmpty}</p>}
      {trail.steps.length > 1 && <input type="range" min={0} max={trail.steps.length - 1}
        aria-label={d.sentenceSlider} value={revision ?? trail.steps.length - 1}
        onChange={e => setRevision(Number(e.target.value))} />}
      {step && <button type="button" onClick={e => onOpen(e.currentTarget, number, step.entry.index)}>
        <span>{step.before && <del>{step.before}</del>}{step.after}</span>
        <small>{d.paragraphChange(step.entry.index)}</small></button>}
    </div>}
    <p className={styles.info}>Odaberi riječ ili povuci tekst. Brzina čitanja je ogledna. Više riječi može pripadati istoj izmjeni.</p>
  </section>;
}
