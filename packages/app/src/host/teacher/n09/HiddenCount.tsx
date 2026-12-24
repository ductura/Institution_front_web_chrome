import { hiddenMessages as hm } from "./hidden.messages.hr";
import type { hiddenChanges } from "./hidden-changes";
import css from "./Explore.module.css";

/** The region stays in the page while no filter is used, so that a screen reader reads the first count too. */
export function HiddenCount({ result }: { result: ReturnType<typeof hiddenChanges> }) {
  const { shown, total, hidden, reasons } = result;
  return <div className={css.hiddenCount} aria-live="polite" aria-atomic="true" data-hidden-count="">
    {reasons.length > 0 && <>
      <p>{hm.count(shown, total, hidden)}</p>
      {hidden > 0 && <ul className={css.hiddenReasons}>{reasons.filter(r => r.count > 0).map(r => <li key={r.reason}>{hm.reason(r.reason, r.count)}</li>)}</ul>}
      {reasons.filter(r => r.count > 0).length > 1 && <p>{hm.overlap}</p>}
    </>}
  </div>;
}
