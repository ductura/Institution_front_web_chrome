import { useState } from "react";
import type { PageFormat } from "@/components/editor/pages/page-format";
import manuscript from "@/components/editor/layout-prefs/StudentManuscript.module.css";
import { RecordLimits } from "../../shared/record-limits/RecordLimits";
import { PaperSheet } from "../../shared/work-paper/PaperSheet";
import paper from "../../shared/work-paper/Paper.module.css";
import { madeMessages } from "./made/messages.hr";
import { n09Messages as m } from "./messages.hr";
import made from "./made/Made.module.css";
import session from "./made/SessionPanel.module.css";
import palettes from "./Palette.module.css";
import styles from "./Replay.module.css";

// An assignment without a work has no record to verify. Keep it distinct from a verified empty record.
export function EmptyReplay({ format, beforeStart }: { format?: PageFormat; beforeStart?: string }) {
  const [navigation, setNavigation] = useState(false);
  return (
    <div className={`${styles.video} ${palettes.palette}`} data-overview={navigation ? "navigation" : "wide"} data-empty-replay="">
      <div className={styles.head}>
        <p>{m.introSessions}</p>
        <button className={styles.navigation} type="button" aria-expanded={navigation} onClick={() => setNavigation(!navigation)}>
          {navigation ? "Sakrij izbornik" : "Prikaži izbornik"}
        </button>
      </div>
      <section data-made="" className={made.card} aria-labelledby="rp-made">
        <header className={made.top}><h2 id="rp-made">{madeMessages.title}</h2></header>
        <div className={styles.emptyChart}>
          {beforeStart ? <strong role="status">{beforeStart}</strong> : <strong>Nema zabilježenih promjena.</strong>}
          <p>Ovdje će se nakon prve zabilježene promjene prikazati sesije pisanja i poglavlja rada.</p>
        </div>
      </section>
      <section className={session.card} data-session-panel="" aria-labelledby="rp-paper">
        <header className={session.head}><h2 id="rp-paper">Tekst rada</h2></header>
        <div className={`${session.frame} ${manuscript.frame}`} tabIndex={0} role="region" aria-label="Papir rada">
          <div className={paper.wrap} data-work-scroll="">
            <PaperSheet {...(format ? { format } : {})} label="Tekst rada" nodes={[]} />
          </div>
        </div>
      </section>
      {!beforeStart && <div className={styles.folds}><RecordLimits /></div>}
    </div>
  );
}
