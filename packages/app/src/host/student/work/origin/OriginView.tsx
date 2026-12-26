"use client";

import { useCallback } from "react";

import { originText as t } from "../../../shared/provenance/origin-messages.hr";
import { shareRows, unknownLine } from "../../../shared/provenance/origin-model";
import type { OriginRead } from "../../../shared/provenance/origin";
import look from "../../look/look.module.css";
import sheet from "../../sheet/sheet.module.css";
import styles from "./Origin.module.css";

/**
 * The composition by origin kind with the captions of the teacher's screen (WEB-0911): same labels, same order,
 * "Nepoznato podrijetlo nije prekršaj…" and "Ductura ne otkriva alate izvan sebe…". The student sees only their own
 * work; the page has no role prop and no figure that is not in the answer. The strip draws the shares of the rows under
 * it, in the same order. VIZ-POLIR-4: headed "Sastav teksta", so it does not repeat the page title "Podrijetlo teksta".
 */
export function OriginView({ read, onRetry }: { read: OriginRead | null; onRetry: () => void }) {
  return (
    <section aria-labelledby="sastav-teksta" className={styles.composition}>
      <h2 id="sastav-teksta" className={sheet.head}>{t.compositionHeading}</h2>
      <p className={look.quiet}>{t.intro}</p>
      <Body read={read} onRetry={onRetry} />
      <p className={sheet.fine}>{t.limits}</p>
    </section>
  );
}

function Body({ read, onRetry }: { read: OriginRead | null; onRetry: () => void }) {
  if (read === null) return <p role="status">{t.loading}</p>;
  if (read.kind === "empty") return <p role="status">{t.empty}</p>;
  if (read.kind === "notFound") return <p role="alert">{t.notFound}</p>;
  if (read.kind === "signedOut") return <p role="alert">{t.signedOut}</p>;
  if (read.kind === "unavailable") {
    return (
      <>
        <p role="alert">{t.unavailable}</p>
        <p><button type="button" className={look.btn} onClick={onRetry}>{t.retry}</button></p>
      </>
    );
  }
  const unknown = unknownLine(read.composition);
  const rows = shareRows(read.composition);
  return (
    <>
      <div className={styles.strip} aria-hidden="true">
        {rows.map((row) => <Part key={row.kind} kind={row.kind} percent={read.composition.shares.find((s) => s.kind === row.kind)?.percent ?? 0} />)}
      </div>
      <ul className={styles.kinds}>
        {rows.map((row) => <li key={row.kind} data-kind={row.kind} data-origin={row.kind}>{row.label}</li>)}
      </ul>
      {unknown !== null && (
        <div className={styles.unknown} data-unknown-notice>
          <p><strong>{unknown}</strong></p>
          <p className="note">{t.unknownNotice}</p>
        </div>
      )}
    </>
  );
}

/** One part of the strip. Its width is set on the element, because the page's policy allows no style attribute. */
function Part({ kind, percent }: { kind: string; percent: number }) {
  const size = useCallback((node: HTMLElement | null) => { if (node) node.style.flexGrow = String(percent); }, [percent]);
  return <span ref={size} data-origin={kind} />;
}
