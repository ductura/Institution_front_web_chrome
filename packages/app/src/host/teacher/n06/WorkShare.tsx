"use client";

// The share of the work by the way its text came in, as one bar with its kinds named. A fact, not a verdict (D-317).
import { useEffect, useMemo, useState } from "react";

import type { OriginComposition } from "../../shared/provenance/origin";
import { readTeacherComposition } from "../../shared/provenance/composition-read";
import { percentHr, teacherShareRows } from "../../shared/provenance/origin-model";
import { paragraphOriginMessages } from "../../shared/paragraph-origin/messages.hr";
import { workFrameMessages as text } from "./messages.hr";
import { shareSegments } from "./timeline-model";
import styles from "./timeline.module.css";

export default function WorkShare({ documentId, folded = false, paragraphs }: {
  documentId: string;
  /** Behind its title, where the page already shows the kinds. */
  folded?: boolean;
  /** The id of the table by paragraphs, when the page has it. */
  paragraphs?: string;
}) {
  const request = useMemo(() => ({ documentId }), [documentId]);
  const [read, setRead] = useState<{ request: typeof request; composition: OriginComposition } | null>(null);
  useEffect(() => {
    let live = true;
    void readTeacherComposition(request.documentId).then((r) => { if (live && r.kind === "ready") setRead({ request, composition: r.composition }); });
    return () => { live = false; };
  }, [request]);
  const composition = read?.request === request ? read.composition : null;
  const shares = composition === null ? [] : teacherShareRows(composition);
  if (composition === null || shares.length === 0) return null;
  const typed = composition.shares.find((s) => s.kind === "typed") ?? null;
  const share = (
    <section className={styles.share} aria-labelledby="udio-rada">
      <h3 id="udio-rada" className="visually-hidden">{text.shareTitle}</h3>
      {typed !== null && typed.codePoints > 0 && <p className={styles.big}><b>{percentHr(typed.percent, typed.codePoints)}</b><span>{text.typedIn}</span></p>}
      {typed !== null && typed.codePoints > 0 && composition.basis !== undefined && <p className={styles.note}>{text.typedOf(typed.codePoints, composition.basis.characters)}</p>}
      <svg className={styles.shareBar} viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {shareSegments(composition).map((s) => <rect key={s.kind} data-kind={s.kind} x={s.from} y={0} width={s.width} height={4} />)}
      </svg>
      <ul className={styles.legend}>{shares.map((s) => <li key={s.kind}><i data-kind={s.kind} />{s.label}</li>)}</ul>
      <p className={styles.note}>{text.shareDerived}</p>
      {paragraphs !== undefined && <p className={styles.note}><a href={`#${paragraphs}`} data-jump="">{paragraphOriginMessages.title}</a></p>}
    </section>
  );
  return folded ? <details className={styles.folded}><summary>{text.shareTitle}</summary>{share}</details> : share;
}
