"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Button } from "@ductura/ui";
import { StudentConfirmation } from "../StudentConfirmation";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { editorPath } from "../enrol/model";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { ICONS, LookPage } from "../look/Look";
import look from "../look/look.module.css";
import sheet from "../sheet/sheet.module.css";
import { Contribution } from "./ContributionCard";
import { workTeamText as t } from "./messages.hr";
import { byName, countOf, fullName, mayFormTeam, plural } from "./model";
import {
  readContribution, readTeam, teamAction,
  type ActionOutcome, type ContributionRead, type TeamAction, type TeamRead,
} from "./read";
import styles from "./Team.module.css";

type Api = ReturnType<typeof createApi>;
const defaultCall = (): Api => createApi();

const FAILURE: Readonly<Record<Exclude<ActionOutcome["kind"], "done" | "signedOut">, string>> = {
  conflict: t.outcome.conflict, notFound: t.outcome.notFound, invalid: t.outcome.invalid, unknown: t.outcome.unknown,
};
const DONE: Readonly<Record<TeamAction["action"], string>> = { create: t.outcome.created, join: t.outcome.joined, leave: t.outcome.left };

/**
 * Student: "Moj tim" (WEB-V19-GRUPA, over student.work-team.*). The team of the student on one assignment:
 * to found or join one (when the students form the teams), the names of the members of the own team only,
 * leaving it after a confirmation, a link to the own work, and what the server recorded for the parts of the
 * team (the same table the teacher sees). A note of success follows only the server's answer (B-6); after any
 * answer, also a refusal, the state is read again, since the server may know something the page did not.
 * `call` is for tests.
 */
export default function TeamPage({ assignmentId, call = defaultCall }: { assignmentId: string; call?: () => Api }) {
  const { base } = useHost();
  const here = appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}/moj-tim`);
  const [team, setTeam] = useState<TeamRead | null>(null);
  const [contribution, setContribution] = useState<ContributionRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState<{ tone: "status" | "alert"; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let live = true;
    void readTeam(call(), assignmentId).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      setTeam(result);
    });
    void readContribution(call(), assignmentId).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      setContribution(result);
    });
    return () => { live = false; };
    // `call` and `here` are stable per visit; the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, assignmentId]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const retry = useCallback(() => { setTeam(null); setContribution(null); setAttempt((n) => n + 1); }, []);

  async function act(body: TeamAction) {
    if (busy !== null) return;
    setNote(null);
    setBusy("teamId" in body ? `join-${body.teamId}` : body.action);
    const outcome = await teamAction(call(), assignmentId, body);
    setBusy(null);
    setConfirming(false);
    if (outcome.kind === "signedOut") { goToSignIn(here); return; }
    setNote(outcome.kind === "done" ? { tone: "status", text: DONE[body.action] } : { tone: "alert", text: FAILURE[outcome.kind] });
    reload();
  }

  const shared = team?.kind === "ok" && team.view.state !== "disabled" && team.view.documentMode === "shared_document";
  const frame = (children: ReactNode) => (
    <LookPage title={t.title} sub={shared ? t.sharedLead : t.lead} back={{ href: appHref(base, `/student/zadatak/${encodeURIComponent(assignmentId)}`), label: t.back, inBar: true }}>
      <div className={`${sheet.stack} ${sheet.full}`}>{children}</div>
    </LookPage>
  );

  if (team === null || team.kind === "signedOut") return frame(<ListSkeleton label={t.loading} />);
  if (team.kind === "notFound") return frame(<LoadAlert body={t.gone} />);
  if (team.kind === "unavailable") return frame(<LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: retry }} />);
  const view = team.view;
  const said = note === null ? null : note.tone === "alert" ? <LoadAlert body={note.text} /> : <p role="status">{note.text}</p>;
  const notice = view.state !== "disabled" && view.documentNotice === "shared_document_members_see_changes" ? <p role="note" className={sheet.fine}>{t.sharedNotice}</p> : null;
  return frame(
    <>
      {said}
      {view.state === "disabled" && <p data-testid="team-disabled">{t.disabled}</p>}
      {view.state === "none" && (
        <div className={styles.team}>
          <section aria-labelledby="tim-bez">
            <h2 id="tim-bez" className={sheet.head}>{t.none.title}</h2>
            <p className={sheet.gap}>{mayFormTeam(view) ? t.none.choice : t.none.assigned}</p>
            {mayFormTeam(view) && (
              <>
                <h3 className={`${sheet.label} ${sheet.gap}`}>{t.openTeamsTitle}</h3>
                {view.openTeams.length === 0 ? <p className={look.quiet}>{t.noOpenTeams}</p> : (
                  <ul className={sheet.rows}>
                    {view.openTeams.map((open, index) => (
                      <li key={open.teamId} data-testid="open-team" className={styles.open}>
                        <span>{t.openTeamLine.replace("{n}", String(index + 1)).replace("{m}", countOf(open.memberCount))}</span>{" "}
                        <button type="button" className={look.btn} aria-busy={busy === `join-${open.teamId}` || undefined} disabled={busy !== null}
                          aria-label={t.joinAria.replace("{n}", String(index + 1)).replace("{m}", countOf(open.memberCount))} onClick={() => void act({ action: "join", teamId: open.teamId })}>
                          {busy === `join-${open.teamId}` ? t.joining : t.join}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}
          </section>
          <div className={styles.acts}>
            {mayFormTeam(view) && <button type="button" className={`${look.btn} ${look.main}`} aria-busy={busy === "create" || undefined} disabled={busy !== null} onClick={() => void act({ action: "create" })}>{busy === "create" ? t.creating : t.create}</button>}
            {notice}
          </div>
        </div>
      )}
      {view.state === "member" && (
        <div className={styles.team}>
          <section aria-labelledby="tim-clanovi">
            <h2 id="tim-clanovi" className={sheet.head}>{t.member.title}</h2>
            <ul className={styles.people}>{byName(view.team.members).map((m, i) => <li key={`${fullName(m)}-${i}`} data-testid="team-member">{fullName(m)}</li>)}</ul>
            <p className={sheet.fine}>{plural(view.team.members.length, t.member.memberCount)}</p>
          </section>
          <div className={styles.acts}>
            <a className={`${look.btn} ${look.main}`} href={appHref(base, editorPath(assignmentId))}>{shared ? t.openSharedWork : t.openWork}{ICONS.arrow}</a>
            {notice}
            <div>
              <button type="button" className={look.link} disabled={busy !== null} onClick={() => setConfirming(true)}>{t.member.leave}</button>
              <p className={sheet.fine}>{shared ? t.member.sharedLeaveHint : t.member.leaveHint}</p>
            </div>
          </div>
          <StudentConfirmation open={confirming} title={t.confirmLeave.title} onClose={() => { if (busy === null) setConfirming(false); }} dismissible={busy === null}
            actions={(
              <>
                <Button tone="quiet" disabled={busy !== null} onClick={() => setConfirming(false)}>{t.confirmLeave.no}</Button>
                <Button busy={busy === "leave"} disabled={busy !== null} onClick={() => void act({ action: "leave" })}>{busy === "leave" ? t.member.leaving : t.confirmLeave.yes}</Button>
              </>
            )}>
            <p>{t.confirmLeave.body}</p>
          </StudentConfirmation>
        </div>
      )}
      {view.state !== "disabled" && (
        <section className={`${sheet.part} ${styles.record}`} aria-labelledby="tim-zapis">
          <h2 id="tim-zapis">{t.contribution.title}</h2>
          <Contribution read={contribution} retry={reload} />
        </section>
      )}
    </>,
  );
}
