"use client";

import { useCallback, useEffect, useState } from "react";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { LoadAlert } from "../../states/States";
import type { NumbersView, WorkNumbers } from "./model";
import { readMyNumbers } from "./read";
import { myNumbersText as t } from "./messages.hr";
import css from "../works-blocks.module.css";

export type MyNumbersRead = { readonly view: NumbersView | null; /** The read runs again after "Pokušaj ponovno". */ readonly again: boolean; readonly retry: () => void };

/**
 * "Moj rad u brojkama" (F4-PM2-R20; M7.13, A-10), read once for "Moji radovi". `here` is the path of the page: after sign-in the
 * student comes back there. Own works only (student-work.works.get); the figures of a work come from its saved versions.
 */
export function useMyNumbers(here: string): MyNumbersRead {
  const { base } = useHost();
  const [view, setView] = useState<NumbersView | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setView(null);
    void readMyNumbers(createApi(), new Date()).then((next) => { if (active) setView(next); });
    return () => { active = false; };
  }, [attempt]);
  useEffect(() => {
    if (view?.kind === "signedOut") goToSignIn(appHref(base, here));
  }, [view, base, here]);
  return { view, again: view === null && attempt > 0, retry: useCallback(() => setAttempt((x) => x + 1), []) };
}

/** The figures of one work: a large number and its unit under it. */
export function NumbersStrip({ n }: { n: WorkNumbers }) {
  return (
    <dl className={css.figures} aria-label={t.title}>
      {/* DIZ-POPIS-RADOVI (Daniel 12. 12., "šta to znači"): a number always comes with its unit, never alone or with an icon. */}
      <div>
        <dt className="visually-hidden">{t.versions}</dt>
        <dd>{n.versions === null ? t.notAvailable : <><strong>{n.versions.more ? t.versionsMore(n.versions.count) : n.versions.count}</strong> {t.versionsUnit(n.versions.count, n.versions.more)}</>}</dd>
      </div>
      <div>
        <dt className="visually-hidden">{t.days}</dt>
        <dd>{n.days === null ? t.notAvailable : <><strong>{n.days.more ? t.daysMore(n.days.count) : n.days.count}</strong> {t.daysUnit(n.days.count, n.days.more)}</>}</dd>
      </div>
    </dl>
  );
}

/** What stands in place of the figures while they are read or when the read did not answer. Who sees them is part of the page's lede (DIZ-POPIS-RADOVI). */
export function NumbersStatus({ read }: { read: MyNumbersRead }) {
  const { view, again } = read;
  return (
    <>
      {view === null && !again ? <p role="status" className="visually-hidden">{t.loading}</p> : null}
      {view?.kind === "signedOut" ? <p role="alert" className={css.notice}>{t.signedOut}</p> : null}
      {view?.kind === "unavailable" || again ? <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: read.retry, busy: again ? t.loading : undefined }} /> : null}
    </>
  );
}
