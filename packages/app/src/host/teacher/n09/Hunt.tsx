"use client";

// PRIJEDLOG, R-42: the reader marks two places on the replay itself, and the sheet then jumps to the middle between them
// and asks again, until one change is left. Not for merging before the owner has seen it.
import { useState } from "react";

import type { ParagraphHistoryEntry } from "@/client/replay-record/replay-player";
import { formatDateTimeHr, pluralHr } from "@/lib/i18n/hr";
import { statesOf } from "./narrowing";
import styles from "./Hunt.module.css";

export function Hunt({ history, ordinal, at, total, timeOf, onShow, onClose }: {
  history: readonly ParagraphHistoryEntry[]; ordinal: number | null; at: number; total: number;
  timeOf: (index: number) => string | null; onShow: (index: number) => void; onClose: () => void;
}) {
  const states = statesOf(history, total);
  // Positions in `states`; `still` is the last one that is as before, `other` the first one known to differ.
  const [marks, setMarks] = useState<{ still: number | null; other: number | null }>({ still: null, other: null });
  const { still, other } = marks;
  const both = still !== null && other !== null;
  const found = both && other - still === 1 ? states[other]! : null;
  const here = states.reduce((last, s, i) => (s.index <= at ? i : last), -1);
  const mark = (same: boolean) => {
    const next = same ? { still: here, other } : { still, other: here };
    if (next.still !== null && next.other !== null && next.other > next.still) {
      const to = next.other - next.still === 1 ? next.other : Math.floor((next.still + next.other) / 2);
      onShow(states[to]!.index);
    }
    setMarks(next);
  };
  const wrong = both && other <= still;
  const left = both && !wrong ? Math.ceil(Math.log2(other - still)) : 0;
  const when = found && timeOf(found.index);
  return (
    <section className={styles.hunt} aria-label="Pronalaženje trenutka promjene" data-hunt="">
      <div role="status">
        {found ? (
          <>
            <p><b>Odlomak {ordinal} promijenio se u promjeni {found.index}{when ? `, u sesiji od ${when}` : ""}.</b></p>
            <p><b>Prije:</b> {found.before || "Odlomak je bio prazan."}</p>
            <p><b>Poslije:</b> {found.after || "Odlomak je bio prazan."}</p>
            {found.gap && <p>Neposredno prije ove promjene u zapisu je prekid, pa se točan trenutak ne vidi.</p>}
          </>
        ) : wrong ? (
          <p><b>Mjesto na kojem je drukčiji mora biti kasnije od mjesta na kojem je još takav.</b> Pomaknite traku i označite ponovno.</p>
        ) : both ? (
          <p><b>Je li odlomak {ordinal} ovdje još takav ili već drukčiji?</b> Ostalo je najviše {left} {pluralHr(left, "korak", "koraka", "koraka")}.</p>
        ) : still !== null ? (
          <p><b>Označeno: još takav.</b> Pomaknite traku na mjesto gdje je odlomak {ordinal} već drukčiji.</p>
        ) : other !== null ? (
          <p><b>Označeno: već drukčiji.</b> Pomaknite traku na mjesto gdje je odlomak {ordinal} još bio takav.</p>
        ) : (
          <p><b>Označite dva mjesta za odlomak {ordinal}.</b> Pomaknite traku i na svakom pritisnite odgovarajući gumb.</p>
        )}
      </div>
      <div className={styles.actions}>
        {!found && <button type="button" onClick={() => mark(true)}>Ovdje je još takav</button>}
        {!found && <button type="button" onClick={() => mark(false)}>Ovdje je već drukčiji</button>}
        {found && <button type="button" onClick={() => setMarks({ still: null, other: null })}>Traži ponovno</button>}
        <button type="button" onClick={onClose}>{found ? "Zatvori" : "Odustani"}</button>
      </div>
    </section>
  );
}
