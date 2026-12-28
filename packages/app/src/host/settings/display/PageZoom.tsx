"use client";
import { useEffect, useState } from "react";

const levels = [25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400, 500];
export const zoomLevel = (n: number) => levels.includes(n) ? n : 100;
const factor = (n: number) => n === 33 ? 1 / 3 : n === 67 ? 2 / 3 : n / 100;

export function usePageZoom(storage: string, slot: HTMLElement | null) {
  const key = storage + ".zoom";
  const read = () => {
    try { return zoomLevel(Number(localStorage.getItem(key))); }
    catch { return 100; }
  };
  const [level, setLevel] = useState(read);
  const [temporary, warn] = useState(false);
  function save(next: number) {
    setLevel(next);
    try {
      if (next === 100) localStorage.removeItem(key);
      else localStorage.setItem(key, String(next));
      warn(false);
    } catch { warn(true); }
  }
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === key || e.key === null) setLevel(zoomLevel(Number(e.newValue)));
    };
    const reset = () => save(100);
    slot?.addEventListener("reset", reset);
    window.addEventListener("storage", sync);
    return () => {
      slot?.removeEventListener("reset", reset);
      window.removeEventListener("storage", sync);
    };
  }, [key, slot]);
  const [sample,inspect]=useState<number>();
  const shown=sample??level;
  useEffect(() => {
    const root = document.documentElement;
    if (shown !== 100) root.style.setProperty("--content-zoom", String(factor(shown)));
    if (shown > 100) root.dataset.enlarged = "true";
    return () => { delete root.dataset.enlarged; root.style.removeProperty("--content-zoom"); };
  }, [shown]);
  return { level, inspect, save, control: <div className="pageZoom" role="group" aria-label="Uvećanje prikaza">
    <span>Uvećanje prikaza</span>
    <div>
      <button type="button" aria-label="Smanji prikaz" disabled={level <= 25} onClick={() => save(levels[levels.indexOf(level) - 1] ?? level)}>−</button>
      <button type="button" aria-label="Vrati prikaz na 100 %" title="Vrati na 100 %" onClick={() => save(100)}>
        <output aria-live="polite">{level}%</output>
      </button>
      <button type="button" aria-label="Povećaj prikaz" disabled={level >= 500} onClick={() => save(levels[levels.indexOf(level) + 1] ?? level)}>+</button>
    </div>
    <div className="extraRow" role="group" aria-label="Brzo uvećanje">
      {[75,90,110,125,150,200].map(n=><button type="button" key={n} aria-pressed={level===n} onClick={()=>save(n)}>{n}%</button>)}
    </div>
    {temporary && <span role="status">Uvećanje vrijedi samo na otvorenoj stranici.</span>}
  </div> };
}
