"use client";

import { Card } from "@ductura/ui";
import { useEffect, useState, type ReactNode } from "react";

import { appHref } from "@/components/index";
import { useHost } from "../../context";
import { LIVE_SESSIONS, OPERATOR_SETTINGS, SECURITY_KEY, SYSTEM_EVENTS, SYSTEM_HEALTH, SYSTEM_TOPOLOGY } from "../paths";
import { operatorSettingsMessages } from "../settings/messages.hr";
import { overviewMessages as t } from "./messages.hr";
import { readOverview, type Overview, type Part } from "./read";
import { eventsLine, healthLine, sessionsLine } from "./view";

type State = { kind: "loading" } | { kind: "ready"; overview: Overview };

function PartCard<T>({ title, part, children }: { title: string; part: Part<T>; children: (data: T) => ReactNode }) {
  if (part.kind !== "ready") return <Card title={title} level={3}><p>{part.kind === "denied" ? t.denied : t.unavailable}</p></Card>;
  return <Card title={title} level={3}>{children(part.data)}</Card>;
}

/**
 * MI-POCETNA: the operator's monitoring panel on its home. Three cards (state of the system, live sessions,
 * events of the last 24 hours) and a navigation to the operator's other pages. Problem reports are not read: they are the faculty's page and the server refuses the operator. It only
 * reads; every card has its own loading, error and "denied" state, so one failed read never hides the others. It has no button of its own: the page's "Pokušaj ponovno" reads it again (`attempt`).
 */
export function OverviewPanel({ attempt = 0 }: { attempt?: number }) {
  const { base } = useHost();
  const [state, setState] = useState<State>({ kind: "loading" });
  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });
    void readOverview().then((overview) => { if (active) setState({ kind: "ready", overview }); });
    return () => { active = false; };
  }, [attempt]);
  const link = (path: string, label: string) => <p><a href={appHref(base, path)}>{label}</a></p>;

  return (
    <Card title={t.title} level={2} busy={state.kind === "loading"}>
      {state.kind === "ready" && (
        <>
          <PartCard title={t.health.title} part={state.overview.health}>
            {(data) => { const line = healthLine(data); return <p>{line.text}</p>; }}
          </PartCard>
          <PartCard title={t.sessions.title} part={state.overview.sessions}>
            {(data) => sessionsLine(data).map((line) => <p key={line}>{line}</p>)}
          </PartCard>
          <PartCard title={t.events.title} part={state.overview.events}>
            {(data) => <p>{eventsLine(data)}</p>}
          </PartCard>
          <nav aria-label={t.links}>
            {link(SYSTEM_HEALTH, t.health.link)}
            {link(SYSTEM_TOPOLOGY, t.topologyLink)}
            {link(LIVE_SESSIONS, t.sessions.link)}
            {link(SYSTEM_EVENTS, t.events.link)}
            {link(SECURITY_KEY, t.securityKey)}
            {link(OPERATOR_SETTINGS, operatorSettingsMessages.title)}
          </nav>
        </>
      )}
    </Card>
  );
}
