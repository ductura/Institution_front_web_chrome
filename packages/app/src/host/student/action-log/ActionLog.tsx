"use client";

import { useEffect, useState } from "react";
import { Button, Card, PageState } from "@ductura/ui";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { zagrebLocalMinute } from "../../../../../../src/components/i18n/zagreb.ts";
import { useHost } from "../../context";
import { rowsOf, type ActionLogEntry } from "./model";
import { readActionLog } from "./read";
import { actionLogText as t } from "./messages.hr";
import css from "../works-blocks.module.css";

type State =
  | { kind: "loading" }
  | { kind: "signedOut" }
  | { kind: "unavailable" }
  | { kind: "ready"; entries: readonly ActionLogEntry[]; next: number | null; more: "idle" | "busy" | "failed" };

/**
 * "Tko je gledao moj rad" (KONZ-STUDENT-WEB), mounted on "Moji radovi". `here` is the path of the page:
 * after sign-in the student comes back there. Own log only (student.action-log.get); older pages by the `next` cursor.
 */
export default function ActionLog({ here }: { here: string }) {
  const { base } = useHost();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setState({ kind: "loading" });
    void readActionLog(createApi(), new Date(), null).then((r) => {
      if (!active) return;
      setState(r.kind === "ok" ? { kind: "ready", entries: r.entries, next: r.next, more: "idle" } : r);
    });
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    if (state.kind === "signedOut") goToSignIn(appHref(base, here));
  }, [state.kind, base, here]);

  const loadOlder = (current: Extract<State, { kind: "ready" }>) => {
    if (current.next === null) return;
    setState({ ...current, more: "busy" });
    void readActionLog(createApi(), new Date(), current.next).then((r) => {
      if (r.kind === "signedOut") return setState({ kind: "signedOut" });
      if (r.kind === "unavailable") return setState({ ...current, more: "failed" });
      setState({ kind: "ready", entries: [...current.entries, ...r.entries], next: r.next, more: "idle" });
    });
  };

  const rows = state.kind === "ready" ? rowsOf(state.entries) : [];
  return (
    <section aria-labelledby="action-log-title" className={`${css.section} ${css.log}`}>
      <h2 id="action-log-title">{t.title}</h2>
      <p className={css.lede}>{t.lead}</p>
      {state.kind === "loading" ? <PageState kind="loading" label={t.loading} lines={2} /> : null}
      {state.kind === "signedOut" ? <p role="alert" className={css.notice}>{t.signedOut}</p> : null}
      {state.kind === "unavailable" ? <PageState kind="error" text={t.unavailable} retryLabel={t.retry} onRetry={() => setAttempt((x) => x + 1)} /> : null}
      {state.kind === "ready" && rows.length === 0 ? <p className={css.logEmpty}>{t.empty}</p> : null}
      {state.kind === "ready" && rows.length > 0 ? (
        <Card title={t.range}>
          <table aria-label={t.table}>
            <thead><tr><th scope="col">{t.when}</th><th scope="col">{t.action}</th><th scope="col">{t.who}</th></tr></thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.seq}>
                  <td><time dateTime={row.at}>{zagrebLocalMinute(row.at).replace("T", " ")}</time></td>
                  <td>{row.action}</td>
                  <td>{row.actor}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {state.more === "failed" ? <p role="alert" className={css.notice}>{t.moreFailed}</p> : null}
          {state.next === null ? null : (
            <Button type="button" disabled={state.more === "busy"} onClick={() => loadOlder(state)}>
              {state.more === "busy" ? t.moreBusy : t.more}
            </Button>
          )}
        </Card>
      ) : null}
    </section>
  );
}
