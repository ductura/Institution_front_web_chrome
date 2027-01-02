"use client";

// E12: the check of the sources in the catalogues, offered before the submission (step 3 and the editor's window).
// The same ExistenceCheck as in "Literatura": it asks only on its button and keeps nothing. It only informs: nothing
// here is given to the step or the window, so no answer can hold "Dalje" or "Predaj rad" (PRODUCT §5 rule 11).
import { useEffect, useRef, useState } from "react";

import { OglIcon, oglStyles as o } from "../../../../../../../src/components/editor/ogl-dialog/parts";
import { ExistenceCheck } from "../../../editor/bibliography/existence/ExistenceCheck";
import { existenceHr } from "../../../editor/bibliography/existence/messages.hr";
import { sourceCheckText as t } from "./messages.hr";
import type { SourcesRead } from "./read-sources";
import styles from "./SourceCheck.module.css";

export type ReadSources = (assignmentId: string) => Promise<SourcesRead>;

// The document reader comes with the first opening, not with the step.
const serverSources: ReadSources = async (assignmentId) => (await import("./read-sources")).readWorkSources(assignmentId);

export default function SourceCheck({ assignmentId, read = serverSources }: { readonly assignmentId: string; readonly read?: ReadSources }) {
  const [state, setState] = useState<SourcesRead | { readonly kind: "closed" | "loading" }>({ kind: "closed" });
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const load = async () => {
    setState({ kind: "loading" });
    const found = await read(assignmentId).catch(() => ({ kind: "unavailable" }) as const);
    if (live.current) setState(found);
  };
  return (
    <details className={styles.check} data-source-check="" onToggle={(event) => { if (event.currentTarget.open && state.kind === "closed") void load(); }}>
      <summary className={o.entry}>
        <OglIcon name="FileCheck2" />
        <span><b>{existenceHr.title}</b><small>{t.small}</small></span>
        <OglIcon name="ChevronRight" size={15} />
      </summary>
      <div className={styles.body}>
        {state.kind === "ready" && state.sources.length > 0 ? <ExistenceCheck sources={state.sources} places={state.places} />
          : state.kind !== "closed" && <p role="status" className={o.note}>{state.kind === "ready" ? t.none : t[state.kind]}</p>}
        {state.kind === "unavailable" && <button type="button" className={o.quiet} onClick={() => void load()}>{t.retry}</button>}
      </div>
    </details>
  );
}
