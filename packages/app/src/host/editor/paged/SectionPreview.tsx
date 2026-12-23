"use client";

import type { Editor } from "@tiptap/core";
import { useMemo, useState } from "react";

import { OglButton, OglCheck, OglField } from "@/components/editor/ogl-modal/OglModal";
import { useSettledDoc } from "@/components/editor/use-editor-read";
import { sectionLayout, type SectionRule } from "./section-layout";
import styles from "./SectionPreview.module.css";

function headingsOf(doc: Editor["state"]["doc"] | null) {
  const rows: { id: string; title: string }[] = [];
  const seen = new Set<string>();
  const repeated = new Set<string>();
  doc?.forEach((node) => {
    if (node.type.name !== "heading") return;
    const id = node.attrs.nodeId;
    if (typeof id !== "string" || !id.trim()) return;
    if (seen.has(id)) repeated.add(id);
    seen.add(id);
    const title = node.textContent.trim();
    if (title) rows.push({ id, title });
  });
  return rows.filter(({ id }) => !repeated.has(id));
}

const numbering = [
  { value: "", label: "Nastavi prethodni oblik" },
  { value: "decimal", label: "Arapski brojevi (1, 2, 3)" },
  { value: "roman", label: "Rimski brojevi (I, II, III)" },
  { value: "hidden", label: "Sakrij broj" },
] as const;

/** A disposable example inside the read-only faculty dialog. The live sheet,
 * document, journal and export use the original rules throughout. */
export function SectionPreview({ editor }: { editor: Editor }) {
  const [expanded, setExpanded] = useState(false);
  const doc = useSettledDoc(editor);
  const headings = useMemo(() => headingsOf(doc), [doc]);
  const [picked, pick] = useState("");
  const [rules, setRules] = useState<SectionRule[]>([]);
  const selected = picked || headings[0]?.id || "";
  const index = headings.findIndex(({ id }) => id === selected);
  const current = rules.find((r) => r.headingId === selected);
  const others = rules.filter((r) => r.headingId !== selected);
  const { pages, issues } = sectionLayout(headings.map(({ id }) => [id]), rules);
  const page = pages[index];
  function update(change: Partial<Omit<SectionRule, "headingId">>) {
    setRules([...others, { headingId: selected, ...current, ...change }]);
  }
  return (
    <details className={styles.preview} onToggle={(event) => setExpanded(event.currentTarget.open)}>
      <summary>Isprobaj zaglavlja i podnožja po naslovima</summary>
      {expanded && <div className={styles.fields}>
        <p><strong>Samo lokalni primjer.</strong> Svaki naslov predstavlja jednu oglednu stranicu.
          Promjene se ne spremaju ni izvoze i nestaju zatvaranjem dijaloga.</p>
        {issues.length > 0 && <p role="status">Neke naslove više nije moguće jednoznačno prepoznati. Njihove su postavke preskočene.</p>}
        {!headings.length ? <p>Za primjer je potreban naslov s jedinstvenom oznakom u radu.</p> : <>
          <OglField name="Od naslova">
            <select value={page ? selected : ""} onChange={(e) => pick(e.target.value)}>
              {!page && <option value="" disabled>Odaberi naslov</option>}
              {headings.map(({ id, title }, i) => <option key={id} value={id}>{`${i + 1}. ${title}`}</option>)}
            </select>
          </OglField>
          {page && <>
            <OglField name="Zaglavlje"><input autoComplete="off" value={page.header}
              onChange={(e) => update({ header: e.target.value })} /></OglField>
            <OglField name="Podnožje"><input autoComplete="off" value={page.footer}
              onChange={(e) => update({ footer: e.target.value })} /></OglField>
            <small>Neizmijenjena polja preuzimaju tekst prethodnog naslova. Za prazno polje izbriši njegov sadržaj.</small>
            <OglField name="Prikaz broja">
              <select value={current?.numbering ?? ""}
                onChange={(e) => update({ numbering: (e.target.value || undefined) as SectionRule["numbering"] })}>
                {numbering.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </OglField>
            <OglCheck label="Počni od 1 na ovom naslovu" checked={!!current?.restart}
              onChange={() => update({ restart: !current?.restart })} />
            <figure className={styles.sample} aria-label="Ogledna stranica">
              <span>{page.header}</span>
              <strong>{headings[index]?.title}</strong>
              <span>{page.footer}</span>
              <b aria-live="polite">{page.label ?? "Bez broja"}</b>
            </figure>
            <OglButton kind="soft" disabled={!current} onClick={() => setRules(others)}>Poništi izmjene naslova</OglButton>
          </>}
        </>}
      </div>}
    </details>
  );
}
