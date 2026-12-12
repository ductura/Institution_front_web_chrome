"use client";

import { useCallback, useEffect, useState } from "react";
import { PageState } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import type { NumbersView, WorkNumbers } from "./model";
import { readMyNumbers } from "./read";
import { myNumbersText as t } from "./messages.hr";
import css from "../works-blocks.module.css";

export type MyNumbersRead = { readonly view: NumbersView | null; readonly retry: () => void };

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
  return { view, retry: useCallback(() => setAttempt((x) => x + 1), []) };
}

/** The figures of one work, inside its card (DIZ-POPIS-RADOVI): the card already says the deadline and the stages. */
export function NumbersStrip({ n }: { n: WorkNumbers }) {
  return (
    <dl className={css.figures} aria-label={t.title} title={t.lead}>
      <div title={t.versions}>
        <dt><span className="visually-hidden">{t.versions}</span><svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16"><path d="M4.5 2.5h5l2.5 2.5v6.5h-7.5zM6.5 13.5h7v-7" /></svg></dt>
        <dd>{n.versions === null ? t.notAvailable : n.versions.more ? t.versionsMore(n.versions.count) : String(n.versions.count)}</dd>
      </div>
      <div title={t.days}>
        <dt><span className="visually-hidden">{t.days}</span><svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16"><path d="M2.5 4h11v9.5h-11zM2.5 7h11M5.5 2.5v3M10.5 2.5v3" /></svg></dt>
        <dd>{n.days === null ? t.notAvailable : n.days.more ? t.daysMore(n.days.count) : String(n.days.count)}</dd>
      </div>
    </dl>
  );
}

/** A read of the figures that did not answer, said once above the cards. The promise that only the student sees them is part of the page's lede (DIZ-POPIS-RADOVI). */
export function NumbersStatus({ read }: { read: MyNumbersRead }) {
  const { view } = read;
  return (
    <>
      {view === null ? <p role="status" className={css.notice}>{t.loading}</p> : null}
      {view?.kind === "signedOut" ? <p role="alert" className={css.notice}>{t.signedOut}</p> : null}
      {view?.kind === "unavailable" ? <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={read.retry} /> : null}
    </>
  );
}
