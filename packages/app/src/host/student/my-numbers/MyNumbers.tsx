"use client";

import { useEffect, useState } from "react";
import { Card, PageState } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import type { NumbersView, WorkNumbers } from "./model";
import { readMyNumbers } from "./read";
import { myNumbersText as t } from "./messages.hr";
import css from "../works-blocks.module.css";

function daysLeftText(n: number): string {
  return n < 0 ? t.duePassed : n === 0 ? t.dueToday : t.daysLeftValue(n);
}

function Figure({ label, value }: { label: string; value: string }) {
  return <div><dt>{label}</dt><dd>{value}</dd></div>;
}

function Numbers({ n }: { n: WorkNumbers }) {
  return (
    <Card title={n.work.title}>
      <p className={css.course}>{n.work.courseName}</p>
      <dl className={css.figures}>
        <Figure label={t.versions} value={n.versions === null ? t.notAvailable : n.versions.more ? t.versionsMore(n.versions.count) : String(n.versions.count)} />
        <Figure label={t.days} value={n.days === null ? t.notAvailable : n.days.more ? t.daysMore(n.days.count) : String(n.days.count)} />
        {n.work.state === "submitted"
          ? <Figure label={t.submitted} value={t.stateSubmitted} />
          : <Figure label={t.daysLeft} value={n.daysLeft === null ? t.notAvailable : daysLeftText(n.daysLeft)} />}
        {n.milestones === null ? null : <Figure label={t.milestones} value={t.milestonesValue(n.milestones.done, n.milestones.total)} />}
      </dl>
    </Card>
  );
}

/**
 * "Moj rad u brojkama" (F4-PM2-R20; M7.13, A-10), mounted on "Moji radovi". `here` is the path of the page: after sign-in the student comes back there.
 * Own works only (student-work.works.get); the figures of a work come from its saved versions and milestones; no rhythm, no comparison.
 */
export default function MyNumbers({ here }: { here: string }) {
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

  return (
    <section aria-labelledby="my-numbers-title" className={css.section}>
      <h2 id="my-numbers-title">{t.title}</h2>
      <p className={css.lede}>{t.lead}</p>
      {view === null ? <PageState kind="loading" label={t.loading} lines={2} /> : null}
      {view?.kind === "empty" ? <PageState kind="empty" text={t.empty} /> : null}
      {view?.kind === "signedOut" ? <p role="alert" className={css.notice}>{t.signedOut}</p> : null}
      {view?.kind === "unavailable" ? <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={() => setAttempt((x) => x + 1)} /> : null}
      {view?.kind === "ready" ? <ul className={css.list}>{view.items.map((n) => <li key={n.work.workId}><Numbers n={n} /></li>)}</ul> : null}
    </section>
  );
}
