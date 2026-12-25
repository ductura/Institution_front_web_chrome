import type { ReactNode } from "react";

import { messagesHr } from "../../../../../../locales/hr.ts";

import { ICONS } from "../../student/look/Look";
import { DocPage } from "../doc/DocPage";
import styles from "../doc/doc.module.css";

const t = messagesHr.howItWorks;

const SEEN_ROWS = ["live", "replay", "compare"] as const;

const draw = (d: string) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
/** Where the text is in each of the four states: the device, the server, the device without a network, the sheet handed in. */
const DRAWN = {
  device: draw("M4 5h16v11H4zM2 19h20M8 12l2.5 2L16 8.5"),
  server: draw("M4 4h16v6H4zM4 14h16v6H4zM7 7h.01M7 17h.01M12 17l1.6 1.4L17 15.5"),
  offline: draw("M4 5h16v11H4zM2 19h20M9 8l6 5M15 8l-6 5"),
  submitted: draw("M6 3h9l4 4v14H6zM15 3v4h4M9 14l2.2 2.2L15.5 12"),
} as const;

const marked = (texts: readonly string[], icon: ReactNode, no = false) => (
  <ul className={styles.marks} data-no={no ? "" : undefined}>{texts.map((text) => <li key={text}>{icon}<span>{text}</span></li>)}</ul>
);
const answer = (yes: boolean) => (
  <td data-no={yes ? undefined : ""}><span>{yes ? ICONS.tick : ICONS.close}{yes ? t.seen.yes : t.seen.no}</span></td>
);

/**
 * "Kako Ductura radi" (DAN-431, J-02). Static: no props, no state, no read; every reader gets the same page.
 * Data location (P-01 to P-04) and the check button (no route yet) are left out on purpose.
 */
export default function HowItWorks({ back }: { back?: { readonly href: string; readonly label: string } }) {
  return (
    <DocPage title={t.title} sub={t.lead} back={back} contents={t.title} sections={[
      { id: "biljezi", title: t.recorded.heading, content: marked([
        t.recorded.changes, t.recorded.sources, t.recorded.versions, t.recorded.rhythm, t.recorded.access,
      ], ICONS.tick) },
      { id: "ne-biljezi", title: t.notRecorded.heading, content: marked([
        t.notRecorded.keys, t.notRecorded.outside, t.notRecorded.authorship,
      ], ICONS.close, true) },
      { id: "vidi", title: t.seen.heading, content: (
        <>
          <div className={styles.tableWrap}>
            <table className={styles.table} aria-labelledby="vidi-naslov">
              <thead>
                <tr>
                  <th scope="col">{t.seen.columns.view}</th>
                  <th scope="col">{t.seen.columns.you}</th>
                  <th scope="col">{t.seen.columns.mentor}</th>
                  <th scope="col">{t.seen.columns.others}</th>
                </tr>
              </thead>
              <tbody>
                {SEEN_ROWS.map((row) => (
                  <tr key={row}><th scope="row">{t.seen.rows[row]}</th>{answer(true)}{answer(true)}{answer(false)}</tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className={styles.meta}>{t.seen.othersNote}</p>
        </>
      ) },
      { id: "sprema", title: t.saving.heading, content: (
        <ul className={styles.states}>
          {(["device", "server", "offline", "submitted"] as const).map((state) => <li key={state}>{DRAWN[state]}<span>{t.saving[state]}</span></li>)}
        </ul>
      ) },
      { id: "provjera", title: t.check.heading, content: <p>{t.check.body}</p> },
      { id: "pravila", title: t.rules.heading, content: <p>{t.rules.body}</p> },
    ]} />
  );
}
