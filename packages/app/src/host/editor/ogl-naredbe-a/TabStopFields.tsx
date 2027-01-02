// ED-POB-121: the tab stops of "Odlomak". Typed in centimetres, kept in twips, ordered from the left on the way out.
import { useState } from "react";
import { MAX_TAB_STOPS, TAB_STOP_ALIGNMENTS, TAB_STOP_LEADERS, type TabStop } from "../../../../../editor-core/src/document/document/layout-v5";
import { OglField } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { paragraphSpacingHr } from "./paragraph-spacing.messages.hr";
import styles from "./StyleGuide.module.css";

const t = paragraphSpacingHr.tabs;
const TWIPS_PER_CM = 1440 / 2.54;
type Row = { position: string; align: TabStop["align"]; leader: "" | NonNullable<TabStop["leader"]> };

const rowOf = (stop: TabStop): Row => ({
  position: (stop.position / TWIPS_PER_CM).toLocaleString("hr-HR", { maximumFractionDigits: 2 }),
  align: stop.align, leader: stop.leader ?? "",
});

/** No row: no stops of its own. `invalid`: a position is missing, out of the page or named twice. */
export function stopsOf(rows: readonly Row[]): TabStop[] | undefined | "invalid" {
  if (!rows.length) return undefined;
  const stops = rows.map(({ position, align, leader }) => {
    const cm = /^\d+([.,]\d+)?$/u.test(position.trim()) ? Number(position.trim().replace(",", ".")) : NaN;
    return { position: cm >= 0.1 && cm <= 50 ? Math.round(cm * TWIPS_PER_CM) : NaN, align, ...(leader && { leader }) };
  }).sort((a, b) => a.position - b.position);
  return stops.some((s, i) => !s.position || s.position === stops[i - 1]?.position) ? "invalid" : stops;
}

export function TabStopFields({ stops, onChange }: { stops?: TabStop[] | null; onChange: (value: TabStop[] | undefined | "invalid") => void }) {
  const [rows, setRows] = useState<Row[]>(() => (stops ?? []).map(rowOf));
  const set = (next: Row[]) => { setRows(next); onChange(stopsOf(next)); };
  const edit = (at: number, part: Partial<Row>) => set(rows.map((row, i) => (i === at ? { ...row, ...part } : row)));
  return <fieldset className={styles.spacing}>
    <legend>{t.title}</legend>
    <p className={styles.deviation}>{stops === null && !rows.length ? t.mixed : t.hint}</p>
    {rows.map((row, at) => <div key={at} className={styles.tabRow} role="group" aria-label={`${t.title} ${at + 1}`}>
      <OglField name={t.position}>
        <input inputMode="decimal" value={row.position} onChange={(e) => edit(at, { position: e.currentTarget.value })} />
      </OglField>
      <OglField name={t.align}>
        <select value={row.align} onChange={(e) => edit(at, { align: e.currentTarget.value as Row["align"] })}>
          {TAB_STOP_ALIGNMENTS.map((value) => <option key={value} value={value}>{t.aligns[value]}</option>)}
        </select>
      </OglField>
      <OglField name={t.leader}>
        <select value={row.leader} onChange={(e) => edit(at, { leader: e.currentTarget.value as Row["leader"] })}>
          {(["", ...TAB_STOP_LEADERS] as const).map((value) => <option key={value} value={value}>{t.leaders[value]}</option>)}
        </select>
      </OglField>
      <button type="button" onClick={() => set(rows.filter((_, i) => i !== at))}>{t.remove}</button>
    </div>)}
    <button type="button" className={styles.tabAdd} disabled={rows.length >= MAX_TAB_STOPS} onClick={() => set([...rows, { position: "", align: "left", leader: "" }])}>{t.add}</button>
    {stopsOf(rows) === "invalid" && <p className={styles.deviation} role="alert">{t.invalid}</p>}
  </fieldset>;
}
