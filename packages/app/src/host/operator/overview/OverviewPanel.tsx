"use client";

import { Button, Card } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import { appHref } from "@/components/index";
import { useHost } from "../../context";
import { LIVE_SESSIONS, SECURITY_KEY, SYSTEM_EVENTS, SYSTEM_HEALTH } from "../paths";
import { overviewMessages as t } from "./messages.hr";
import { readOverview, type Overview, type Part } from "./read";
import { eventsLine, healthLine, reportsLine, sessionsLine } from "./view";

type State = { kind: "loading" } | { kind: "ready"; overview: Overview };

function PartCard<T>({ title, part, link, children }: { title: string; part: Part<T>; link?: ReactNode; children: (data: T) => ReactNode }) {
  if (part.kind !== "ready") return <Card title={title} level={3} error={part.kind === "denied" ? t.denied : t.unavailable} />;
  return <Card title={title} level={3}>{children(part.data)}{link}</Card>;
}

/**
 * MI-POCETNA: the operator's monitoring panel on its home. Four cards (state of the system, live sessions,
 * events of the last 24 hours, open problem reports), each with a link to the page that already shows it. It only
 * reads; every card has its own loading, error and "denied" state, so one failed read never hides the others.
 */
export function OverviewPanel() {
  const { base } = useHost();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void readOverview().then((overview) => { if (active) setState({ kind: "ready", overview }); });
    return () => { active = false; };
  }, [attempt]);
  const link = (path: string, label: string) => <p><a href={appHref(base, path)}>{label}</a></p>;

  return (
    <Card title={t.title} level={2} busy={state.kind === "loading"}>
      {state.kind === "ready" && (
        <>
          <PartCard title={t.health.title} part={state.overview.health} link={link(SYSTEM_HEALTH, t.health.link)}>
            {(data) => { const line = healthLine(data); return <p role={line.bad ? "alert" : "status"}>{line.text}</p>; }}
          </PartCard>
          <PartCard title={t.sessions.title} part={state.overview.sessions} link={link(LIVE_SESSIONS, t.sessions.link)}>
            {(data) => sessionsLine(data).map((line) => <p key={line}>{line}</p>)}
          </PartCard>
          <PartCard title={t.events.title} part={state.overview.events} link={link(SYSTEM_EVENTS, t.events.link)}>
            {(data) => <p>{eventsLine(data)}</p>}
          </PartCard>
          <PartCard title={t.reports.title} part={state.overview.reports}>
            {(data) => <p>{reportsLine(data)}</p>}
          </PartCard>
          <nav aria-label={t.links}>{link(SECURITY_KEY, t.securityKey)}</nav>
          <Button onClick={() => { setState({ kind: "loading" }); setAttempt((n) => n + 1); }}>{t.retry}</Button>
        </>
      )}
    </Card>
  );
}
