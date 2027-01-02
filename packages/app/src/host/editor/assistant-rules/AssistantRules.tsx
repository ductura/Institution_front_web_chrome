"use client";

// ED-09 (NF2-P9): "Pravila za ovaj zadatak" below the Asistent card, as in the prototype's
// aiCard: the policy in bold, every purpose with ✓ or × (the sign is hidden, the words are read),
// the line about tools outside Ductura, and the way to the notice and to the declaration.
// ED-12 (NF2-P12, dio a): "Izjava o korištenju alata" opens the declaration's dialog in place, so the
// student keeps their place in the text; filling it in stays on its page ("Uredi izjavu").
import { Dialog } from "@ductura/ui";
import { useMemo, useState } from "react";

import { OglEntry, OglScope, oglStyles as o } from "@/components/editor/ogl-dialog/parts";
import { goToSignIn } from "../../../../../../src/client/api";
import { appHref } from "../../../../../../src/components/shell/nav.ts";
import { useRegion } from "../../settings/region/use-region";
import { summaryLines, type SummaryInput } from "../../student/notice/summary";
import { assistantRulesHr as t } from "./messages.hr";
import { declarationPath, instructionTime, writingHours, instructionsOf, noticePath, rulesViewOf, useAssignmentNotice, workPath, type RulesView } from "./assistant-rules";
import styles from "./AssistantRules.module.css";
import { lazyDialog } from "../../lazy-part";

// Loaded apart from the editor: drawn only once it is opened.
const DeclarationDialog = lazyDialog(() => import("../../student/submission/declaration/DeclarationDialog").then((m) => m.default), true);

export function AssistantRulesView({ view, noticeHref, declarationHref, onDeclaration }: {
  view: RulesView; noticeHref: string; declarationHref: string;
  /** Opens the declaration's dialog; without it the declaration is a link to its page. */
  onDeclaration?: () => void;
}) {
  return (
    <section className={styles.rules} aria-labelledby="ed09-rules-title" data-assistant-rules={view.kind}>
      <h3 id="ed09-rules-title" className={styles.title}>{t.title}</h3>
      <div className={styles.card} aria-busy={view.kind === "loading" || undefined}>
        {view.kind === "loading" ? <p role="status" className={styles.muted}>{t.loading}</p> : null}
        {view.kind === "unavailable" ? <p role="status" className={styles.muted}>{t.unavailable}</p> : null}
        {view.kind === "rules" ? <>
          <p className={styles.policy}><b>{view.policy}</b></p>
          {view.purposes === null ? <p className={styles.none}>{t.none}</p> : (
            <ul className={styles.list}>
              {view.purposes.map((p) => (
                <li key={p.key} className={styles.purpose} data-allowed={p.allowed}>
                  <span className={p.allowed ? styles.yes : styles.no} aria-hidden="true">{p.allowed ? "✓" : "×"}</span>
                  <span>
                    {p.label}<span className={styles.sr}>, {p.allowed ? t.allowed : t.notAllowed}</span>
                    {p.why ? <span className={styles.why}>{p.why}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </> : null}
      </div>
      {view.kind === "rules" && view.example && (
        <div data-statement-example="">
          <p className={styles.policy}><strong>{t.exampleTitle}</strong></p>
          <p className={styles.policy}>„{view.example}”</p>
          <p className={styles.muted}>{t.exampleNote}</p>
        </div>
      )}
      <p className={styles.muted}>{t.outside}</p>
      <div className={styles.links}>
        <a className={styles.btn} href={noticeHref}>{t.readNotice}</a>
        {onDeclaration === undefined ? <a className={styles.btn} href={declarationHref}>{t.declaration}</a> : <>
          <button type="button" className={styles.btn} aria-haspopup="dialog" onClick={onDeclaration}>{t.declaration}</button>
          <a className={styles.btn} href={declarationHref}>{t.editDeclaration}</a>
        </>}
      </div>
    </section>
  );
}

export function AssistantRules({ assignmentId, base }: { assignmentId: string; base: string }) {
  const read = useAssignmentNotice(assignmentId);
  const [declaring, setDeclaring] = useState(false);
  const [open, setOpen] = useState(false);
  // ED-OGL-5: the panel keeps only the sample's row; the rules open as a window in the sample's modal style.
  return <>
    <div data-ogl="">
      <OglEntry icon="FileCheck2" title={t.title} small={t.entrySmall} aria-haspopup="dialog" data-entry="assistant-rules" onClick={() => setOpen(true)} />
    </div>
    <Dialog open={open} sheet title={t.title} onClose={() => setOpen(false)}>
      <OglScope />
      <AssistantRulesView view={rulesViewOf(read)} noticeHref={appHref(base, noticePath(assignmentId))}
        declarationHref={appHref(base, declarationPath(assignmentId))} onDeclaration={() => setDeclaring(true)} />
      <footer className={o.foot}>
        <button type="button" className={o.quiet} onClick={() => setOpen(false)}>{t.close}</button>
      </footer>
    </Dialog>
    {/* The shared Dialog puts the focus back on the button that opened it. */}
    {declaring && <DeclarationDialog assignmentId={assignmentId} open onClose={() => setDeclaring(false)}
      onSignIn={() => goToSignIn(appHref(base, workPath(assignmentId)))} />}
  </>;
}

/** The draft's deadline already includes the student's extension. Other views only need the instructions. */
export function NoticeInstructions({ assignmentId, dueAt }: { assignmentId: string; dueAt?: string }) {
  const read = useAssignmentNotice(assignmentId);
  const text = instructionsOf(read);
  const estimate = useMemo(() => instructionTime(text), [text]);
  if (read?.kind !== "available") return null;
  const hours = writingHours(read);
  const rules = dueAt ? rulesViewOf(read) : null;
  return (
    <>
      {dueAt && rules && <TaskFacts notice={read.view} dueAt={dueAt} policy={rules.kind === "rules" ? rules.policy : t.unavailable} />}
      {estimate && <small data-instruction-time="">{estimate}</small>}
      {hours && <small data-writing-hours="" style={{ display: "block" }}>{t.writingHours(hours.from, hours.to)}. {t.writingHoursNote}</small>}
      {/* ED-POB-07: a paragraph of the teacher's text is a paragraph for a screen reader, which can then step through them. */}
      {text?.split(/\n\s*\n/u).map((part, i) => <p key={i} className={styles.instructions} style={{ overflowWrap: "anywhere" }}>{part}</p>)}
    </>
  );
}

function TaskFacts({ notice, dueAt, policy }: {
  notice: SummaryInput; dueAt: string; policy: string;
}) {
  const region = useRegion("hr");
  const [deadline, length] = summaryLines({ ...notice, dueAt }, region.deadline);
  return <ul>
    <li>{deadline}</li>
    <li>{length}</li>
    <li>{t.policyLabel} <span>{policy}</span></li>
  </ul>;
}
