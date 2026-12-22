"use client";

import { Button, Card, Checkbox, DataTable, Select, TextField, type DataTableColumn } from "@ductura/ui";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";
import { goToSignIn } from "@/client/api";

import { useHost } from "../../context";
import { useActionList, type ActionList } from "../../shared/actions/action-list";
import { ActionResult } from "../../shared/actions/ActionResult";
import { settleWrite, type Refusal } from "../../shared/actions/write-outcome";
import { milestoneTemplateMessages as t } from "./messages.hr";
import {
  MAX_MILESTONES, SUBMITS, changed, checkDraft, draftOf, emptyMilestone, isValid, move,
  type Draft, type DraftErrors, type DraftMilestone, type Submits, type TemplateVersion,
} from "./model";
import { readTemplate, saveTemplate, type Template } from "./read";
import { useRegion } from "../../settings/region/use-region";
import type { Stamp } from "../../settings/region/region";

const PATH = "/ustanova/predlozak-etapa";

const versionLine = (v: TemplateVersion, date: Stamp["date"]) => t.versionOf.replace("{n}", String(v.version)).replace("{date}", date(v.effectiveFrom));

const historyColumns = (date: Stamp["date"]): DataTableColumn<TemplateVersion>[] => [
  { id: "version", header: t.colVersion, cell: (v) => v.version, numeric: true, rowHeader: true },
  { id: "from", header: t.colFrom, cell: (v) => date(v.effectiveFrom) },
  { id: "count", header: t.colCount, cell: (v) => v.milestones.length, numeric: true },
  { id: "final", header: t.colFinal, cell: (v) => (v.requireFinalStageApproval ? t.yes : t.no) },
];

function Current({ version }: { version: TemplateVersion | null }) {
  const { date } = useRegion("hr");
  if (version === null) return <Card title={t.currentHeading} level={2}><p>{t.noVersion}</p></Card>;
  return (
    <Card title={t.currentHeading} level={2}>
      <p>{versionLine(version, date)}</p>
      {version.milestones.length === 0 ? <p>{t.noMilestones}</p> : (
        <ol>
          {version.milestones.map((m, i) => (
            <li key={i}>{t.summaryOf(m.title, m.relativeDue === undefined ? t.noDue : `${m.relativeDue} d`, t.submitsOptions[m.submits])}</li>
          ))}
        </ol>
      )}
      <p>{t.requireFinalStageApproval}: {version.requireFinalStageApproval ? t.yes : t.no}</p>
    </Card>
  );
}

const refused = ({ status }: Refusal) => (status === 409 ? t.stale : status === 422 ? t.invalid : undefined);

/** The form for the next version, over the version in force. After a 409 it keeps the draft and saves over the new version. */
function TemplateForm({ current, actions }: { current: TemplateVersion | null; actions: ActionList<Template> }) {
  const [draft, setDraft] = useState<Draft>(() => draftOf(current));
  const [errors, setErrors] = useState<DraftErrors>({ rows: {} });
  const [hint, setHint] = useState<string | null>(null);
  const { base } = useHost();
  // A saved form starts over from the new version, so it is locked from the send to the reread list.
  const locked = actions.busy || actions.refreshing;

  const edit = (next: Draft) => { setDraft(next); setErrors({ rows: {} }); setHint(null); };
  const patch = (key: number, part: Partial<DraftMilestone>) =>
    edit({ ...draft, milestones: draft.milestones.map((m) => (m.key === key ? { ...m, ...part } : m)) });

  const save = async () => {
    const found = checkDraft(draft);
    setErrors(found);
    if (!isValid(found)) return;
    if (!changed(current, draft)) { setHint(t.noChange); return; }
    const saved = await actions.act(() => settleWrite(() => saveTemplate(current?.version ?? 0, draft)), {
      done: (r) => t.saved.replace("{n}", String(r.body.version)), unconfirmed: t.unconfirmed, refused,
    });
    if (saved?.kind === "refused" && saved.status === 401) goToSignIn(appHref(base, PATH));
  };

  const summary = [
    ...(errors.form === undefined ? [] : [t.errors[errors.form]]),
    ...Object.values(errors.rows).flatMap((row) => [row.title, row.due].flatMap((code) => (code === undefined ? [] : [t.errors[code]]))),
  ];
  const last = draft.milestones.length - 1;
  return (
    <Card title={t.formHeading} level={2}>
      <div role="group" aria-label={t.formHeading}>
        {summary.length > 0 && (
          <div role="alert">
            <p>{t.errorSummary}</p>
            <ul>{[...new Set(summary)].map((m) => <li key={m}>{m}</li>)}</ul>
          </div>
        )}
        <h3>{t.milestonesHeading}</h3>
        {draft.milestones.length === 0 && <p>{t.noMilestones}</p>}
        {draft.milestones.map((m, i) => {
          const row = errors.rows[m.key];
          const n = String(i + 1);
          return (
            <fieldset key={m.key} disabled={locked}>
              <legend>{t.milestone.replace("{n}", n)}</legend>
              <TextField label={t.title_} value={m.title} error={row?.title === undefined ? undefined : t.errors[row.title]} onChange={(e) => patch(m.key, { title: e.target.value })} />
              <TextField
                label={t.relativeDue} hint={t.relativeDueHint} inputMode="numeric" value={m.due}
                error={row?.due === undefined ? undefined : t.errors[row.due]} onChange={(e) => patch(m.key, { due: e.target.value })}
              />
              <Select
                label={t.submits} value={m.submits}
                options={SUBMITS.map((value) => ({ value, label: t.submitsOptions[value] }))}
                onChange={(e) => patch(m.key, { submits: e.target.value as Submits })}
              />
              <Button tone="quiet" disabled={i === 0} onClick={() => edit({ ...draft, milestones: move(draft.milestones, i, -1) })}>{t.moveUp.replace("{n}", n)}</Button>
              <Button tone="quiet" disabled={i === last} onClick={() => edit({ ...draft, milestones: move(draft.milestones, i, 1) })}>{t.moveDown.replace("{n}", n)}</Button>
              <Button tone="quiet" onClick={() => edit({ ...draft, milestones: draft.milestones.filter((x) => x.key !== m.key) })}>{t.remove.replace("{n}", n)}</Button>
            </fieldset>
          );
        })}
        <Button tone="secondary" disabled={locked || draft.milestones.length >= MAX_MILESTONES} onClick={() => edit({ ...draft, milestones: [...draft.milestones, emptyMilestone()] })}>{t.add}</Button>
        {draft.milestones.length >= MAX_MILESTONES && <p>{t.maxReached}</p>}
        <Checkbox label={t.requireFinalStageApproval} checked={draft.requireFinalStageApproval} disabled={locked} onChange={(e) => edit({ ...draft, requireFinalStageApproval: e.target.checked })} />
        <Button busy={locked} onClick={() => void save()}>{actions.busy ? t.saving : t.save}</Button>
        <Button tone="quiet" disabled={locked} onClick={() => { setDraft(draftOf(current)); setErrors({ rows: {} }); setHint(null); }}>{t.reset}</Button>
      </div>
      {hint !== null && <p role="status">{hint}</p>}
    </Card>
  );
}

/**
 * WEB-V16-ETAPE-ADMIN: the administrator edits the institution's milestone template over
 * institution.milestone-template.get/.put. Saving sends `expectedVersion`; a 409 reloads the version in force and keeps the draft.
 */
export default function MilestoneTemplatePage() {
  const { date } = useRegion("hr");
  const { base } = useHost();
  const actions = useActionList(readTemplate);
  const { list, formKey, refresh } = actions;

  useEffect(() => {
    if (list.kind === "signedOut") goToSignIn(appHref(base, PATH));
  }, [list, base]);

  const content = () => {
    if (list.kind === "loading") return <Card title={t.currentHeading} level={2}><p role="status">{t.loading}</p></Card>;
    if (list.kind === "signedOut") return <Card title={t.currentHeading} level={2}><p role="alert">{t.signedOut}</p></Card>;
    if (list.kind === "denied") return <Card title={t.currentHeading} level={2}><p role="alert">{t.denied}</p></Card>;
    if (list.kind !== "ok") {
      return (
        <Card title={t.currentHeading} level={2}>
          <p role="alert">{t.unavailable}</p>
          <Button onClick={() => void refresh()}>{t.retry}</Button>
        </Card>
      );
    }
    return (
      <>
        <Current version={list.value.current} />
        <TemplateForm
          key={formKey}
          current={list.value.current}
          actions={actions}
        />
        {list.value.versions.length > 0 && (
          <Card title={t.historyHeading} level={2}>
            <DataTable
              caption={t.historyCaption} columns={historyColumns(date)}
              rows={[...list.value.versions].sort((a, b) => b.version - a.version)} rowKey={(v) => String(v.version)} empty={t.noVersion}
            />
          </Card>
        )}
      </>
    );
  };
  return <><ActionResult actions={actions} />{content()}</>;
}
