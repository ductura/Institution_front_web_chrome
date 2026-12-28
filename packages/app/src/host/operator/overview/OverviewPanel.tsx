"use client";
import {useHiddenCardFields} from "../../settings/display/CardFields";

import { Card, StatTile } from "@ductura/ui";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";
import { useHost } from "../../context";
import { SETTINGS_ACCOUNTS } from "../../../routes";
import { INFRASTRUCTURE, LIVE_SESSIONS, OPERATOR_SETTINGS, SECURITY_KEY, SYSTEM_EVENTS, SYSTEM_HEALTH } from "../paths";
import { scopeOf } from "../sessions-live/read";
import { operatorSettingsMessages } from "../settings/messages.hr";
import { overviewMessages as t } from "./messages.hr";
import pageStyles from "../operator-page.module.css";
import styles from "./overview.module.css";
import { readOverview, type Overview } from "./read";
import { eventsTile, healthTile, loadTile, sessionsTile, tileOf, type Tile } from "./view";

type State = { kind: "loading" } | { kind: "ready"; overview: Overview };

/**
 * MI-POCETNA, OP-EKRAN-MJERILA: the top row of the operator's home. Four tiles (state of the system, live
 * sessions, events of the last 24 hours, load of the servers), each leading to the page that explains it, and a
 * navigation to the operator's other pages. Problem reports are not read: they are the faculty's page and the
 * server refuses the operator. It only reads; every tile has its own "denied" and "unavailable" state, so one
 * failed read never hides the others. It has no button of its own: the page's "Pokušajte ponovno" reads it again
 * (`attempt`).
 */
export function OverviewPanel({ attempt = 0 }: { attempt?: number }) {
  const { base, role, accounts = [] } = useHost();
  const hiddenFields = useHiddenCardFields();
  // Only ready tiles can hide a secondary detail. Denials and unavailable states always keep their explanation.
  const optional = (tile: Tile, field: "healthInfo" | "institutions" | "latest" | "memory") =>
    hiddenFields.includes(field) ? { ...tile, detail: undefined } : tile;
  const scope = scopeOf(role, accounts);
  const [state, setState] = useState<State>({ kind: "loading" });
  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });
    void readOverview({ scope }).then((overview) => { if (active) setState({ kind: "ready", overview }); });
    return () => { active = false; };
  }, [attempt, scope]);
  const healthy=state.kind==="ready"&&state.overview.health.kind==="ready"&&healthTile(state.overview.health.data).tone==="ok";
  const to = (path: string, label: string) => ({ href: appHref(base, path), label });
  const link = (path: string, label: string) => <li><a href={appHref(base, path)}>{label}</a></li>;

  return (
    <>
      {state.kind === "loading" ? <Card title={t.title} level={2} busy /> : (
        <section className={pageStyles.tiles} aria-label={t.title}
          data-card-tiles={[healthy?"healthInfo":"",state.overview.sessions.kind==="ready"?"institutions":"",state.overview.events.kind==="ready"?"latest":"",state.overview.load.kind==="ready"?"memory":""].join(" ")}>
          <StatTile title={t.health.title} level={2} {...tileOf(state.overview.health, data=>healthy?optional(healthTile(data),"healthInfo"):healthTile(data))} link={to(SYSTEM_HEALTH, t.health.open)} />
          <StatTile title={t.sessions.title} level={2} {...tileOf(state.overview.sessions, (data) => optional(sessionsTile(data, scope), "institutions"))} link={to(LIVE_SESSIONS, t.sessions.open)} />
          <StatTile title={t.events.title} level={2} {...tileOf(state.overview.events, data => optional(eventsTile(data), "latest"))} link={to(SYSTEM_EVENTS, t.events.open)} />
          <StatTile title={t.load.title} level={2} {...tileOf(state.overview.load, data => optional(loadTile(data), "memory"))} link={to(INFRASTRUCTURE, t.load.open)} />
        </section>
      )}
      <nav className={styles.more} aria-label={t.links}>
        <ul>
          {link(SYSTEM_HEALTH, t.health.link)}
          {link(LIVE_SESSIONS, t.sessions.link)}
          {link(SYSTEM_EVENTS, t.events.link)}
          {link(SECURITY_KEY, t.securityKey)}
          {SETTINGS_ACCOUNTS.some((kind) => accounts.includes(kind)) && link(OPERATOR_SETTINGS, operatorSettingsMessages.title)}
        </ul>
      </nav>
    </>
  );
}
