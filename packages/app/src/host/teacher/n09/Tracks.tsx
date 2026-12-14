import { useEffect, useMemo, useRef, useState } from "react";
import { TrackRow } from "./TrackRow";
import { trackWords } from "./trackWords";
import type { SessionPiece } from "./video";
import styles from "./Tracks.module.css";

type Props = {
  lanes: ReadonlyMap<number, readonly SessionPiece[]>;
  initial: number | null;
  blocked: boolean;
  expanded: boolean;
  onExpand: () => void;
  onOpen: (from: HTMLElement, number: number, change?: number) => void;
};

export function Tracks({ lanes, initial, blocked, expanded, onExpand, onOpen }: Props) {
  const rows = useMemo(() => Array.from(lanes, ([number, pieces]) => {
    const words = trackWords(pieces);
    const starts = words.flatMap((w, i) => !w.gap && (!i || words[i - 1]?.gap || words[i - 1]?.sentence !== w.sentence) ? [i] : []);
    return { number, words, starts };
  }), [lanes]);
  const [selected, select] = useState(initial);
  const [positions, setPositions] = useState<Record<number, number>>({});
  const [running, play] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [progress, renderProgress] = useState(0);
  const fraction = useRef(0);
  const setProgress = (value: number) => {
    fraction.current = value;
    renderProgress(value);
  };
  const row = rows.find((r) => r.number === selected) ?? rows[0]!;
  const { number, words, starts } = row;
  const index = positions[number] ?? starts[0] ?? 0;
  const word = words[index];
  function seek(id: number, i: number) {
    select(id);
    setPositions((prior) => ({ ...prior, [id]: i }));
    setProgress(0);
    play(false);
  }

  useEffect(() => {
    const pause = () => { if (document.hidden) play(false); };
    document.addEventListener("visibilitychange", pause);
    return () => document.removeEventListener("visibilitychange", pause);
  }, []);
  useEffect(() => { if (blocked) play(false); }, [blocked]);
  // This is a reading pace, independent of the recorded change clock.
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
      if (!next || next.gap) {
        setProgress(1);
        play(false);
        return;
      }
      setPositions((prior) => ({ ...prior, [number]: index + 1 }));
      setProgress(0);
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [running, blocked, word, number, words, index, speed]);

  return <section className={styles.folio} data-tracks="" aria-label="Sesije pisanja">
    <div className={styles.head}><h2>Sesije pisanja</h2>
      <button type="button" aria-controls="rp-details" aria-expanded={expanded} onClick={() => { play(false); onExpand(); }}>
        {expanded ? "Sakrij promjene" : "Istraži promjene"}
      </button>
    </div>
    <div className={styles.tracks}>
      {rows.map((r) => {
        const active = r === row;
        const i = positions[r.number] ?? r.starts[0] ?? 0;
        if (!r.starts.length) return <button key={r.number} type="button" className={styles.empty}
          onClick={(e) => onOpen(e.currentTarget, r.number)}>Sesija {r.number} · Otvori zapis bez unesenih riječi</button>;
        return <TrackRow key={r.number} number={r.number} words={r.words} active={active} index={i}
          progress={active ? progress : 0} playing={active && running}
          onSeek={(j) => { if (!r.words[j]?.gap) seek(r.number, j); }}
          onToggle={() => {
            if (active && running) { play(false); return; }
            if (!active) seek(r.number, i);
            else if (progress === 1) {
              const next = words.findIndex((w, j) => j > i && !w.gap);
              seek(number, next < 0 ? starts[0]! : next);
            }
            play(true);
          }} />;
      })}
    </div>
    <div className={styles.deck}>
      {word && !word.gap && <div className={styles.nav}>
        <button type="button" disabled={word.sentence <= 1} aria-label="Prethodna rečenica" onClick={() => seek(number, starts[word.sentence - 2]!)}>‹</button>
        <button type="button" title="Otvori izvornu promjenu" onClick={(e) => onOpen(e.currentTarget, number, word.change)}>Rečenica {word.sentence} od {starts.length}</button>
        <button type="button" disabled={word.sentence >= starts.length} aria-label="Sljedeća rečenica" onClick={() => seek(number, starts[word.sentence]!)}>›</button>
      </div>}
      <select aria-label="Brzina čitanja" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
        {[0.5, 1, 1.5, 2].map((v) => <option key={v} value={v}>{String(v).replace(".", ",")}×</option>)}
      </select>
      <button type="button" className={styles.open} onClick={(e) => onOpen(e.currentTarget, number)}>Otvori sesiju {number}</button>
    </div>
    <p>Odaberi riječ ili povuci tekst. Trake prate redoslijed unosa, uključujući naknadno obrisane riječi. Brzina čitanja je ogledna.</p>
  </section>;
}
