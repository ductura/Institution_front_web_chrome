"use client";

// ED-POB-106: at the top of "Izvoz rada", the sources nothing cites, so the student may take some of them into this
// one Word file or PDF. Nothing is ticked at the start, nothing is kept, and the work does not change.
import { useEffect, useMemo, useState } from "react";

import type { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { useInstitutionStyle } from "../citation-styles/use-institution-style";
import { effectiveStyle, defaultEffectiveStyle, sheetEntries, styledLiterature, type EffectiveStyle } from "../bibliography/student/styled-entries";
import { oglAlatiHr } from "./messages.hr";
import styles from "./UncitedChoice.module.css";

const t = oglAlatiHr.export.uncited;
/** The server takes this many ids; with every source ticked it is asked for "all" instead. */
export const MOST_UNCITED = 100;

export function askedFor(offered: readonly string[], chosen: ReadonlySet<string>): { count: number; query: string | undefined; tooMany: boolean } {
  const picked = offered.filter((id) => chosen.has(id));
  const all = picked.length === offered.length;
  return {
    count: picked.length,
    query: picked.length === 0 ? undefined : all ? "all" : picked.join(","),
    tooMany: !all && picked.length > MOST_UNCITED,
  };
}

type Props = {
  editor: NonNullable<ReturnType<typeof useLocalEditorIfAny>>;
  assignmentId?: string;
  chosen: ReadonlySet<string>;
  onChosen: (chosen: ReadonlySet<string>) => void;
  onOffered: (ids: readonly string[]) => void;
};

export function UncitedChoice(props: Props) {
  return props.assignmentId === undefined
    ? <List {...props} shown={defaultEffectiveStyle()} />
    : <Assigned {...props} assignmentId={props.assignmentId} />;
}

function Assigned({ assignmentId, ...props }: Props & { assignmentId: string }) {
  return <List {...props} shown={effectiveStyle(useInstitutionStyle(assignmentId))} />;
}

function List({ editor, chosen, onChosen, onOffered, shown }: Props & { shown: EffectiveStyle }) {
  // The work as it stands when the window opens.
  const [json] = useState(() => editor.getJSON());
  const sources = useMemo(
    () => sheetEntries(json, shown.style, styledLiterature(json, shown.style)).filter((entry) => entry.uncited),
    [json, shown.style],
  );
  const ids = sources.map(({ sourceId }) => sourceId).join(",");
  useEffect(() => { onOffered(ids === "" ? [] : ids.split(",")); }, [ids, onOffered]);
  if (sources.length === 0) return null;

  const toggle = (id: string) => {
    const next = new Set(chosen);
    if (!next.delete(id)) next.add(id);
    onChosen(next);
  };
  return (
    <section className={styles.uncited} aria-labelledby="uncited-title">
      <h3 id="uncited-title">{t.title}</h3>
      <p className={styles.hint} id="uncited-note">{t.note}</p>
      <ul aria-labelledby="uncited-title" aria-describedby="uncited-note">
        {sources.map(({ sourceId, text }) => (
          <li key={sourceId}>
            <label>
              <input type="checkbox" checked={chosen.has(sourceId)} onChange={() => toggle(sourceId)} />
              <span>{text}</span>
            </label>
          </li>
        ))}
      </ul>
      <p className={styles.hint}>{t.once}</p>
      {askedFor(sources.map(({ sourceId }) => sourceId), chosen).tooMany && <p role="alert" className={styles.alert}>{t.tooMany}</p>}
    </section>
  );
}
