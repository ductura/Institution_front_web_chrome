"use client";

import { useCitationChoices } from "../../shared/use-citation-choices";
import { readOnlyCitationStyle } from "../../shared/read-only-citation-style";
import { Button, Card, Checkbox, DataTable, Select, TextField, type DataTableColumn } from "@ductura/ui";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";
import { goToSignIn } from "@/client/api";

import { DeniedState, LoadAlert } from "../../states/States";

import { useHost } from "../../context";
import fields from "../../shared/form/form-fields.module.css";
import { useActionList, type ActionList } from "../../shared/actions/action-list";
import { ActionResult } from "../../shared/actions/ActionResult";
import { settleWrite, type Refusal } from "../../shared/actions/write-outcome";
import { workTemplateMessages as t } from "./messages.hr";
import {
  CITATION_STYLES, MAX_SECTIONS, TITLE_FIELDS, WORK_TYPES, changed, checkDraft, draftOf, emptySection, isValid, isWorkType, move, rebase, styleOf, withField,
  type CitationStyleId, type Draft, type DraftErrors, type DraftSection, type Editing, type TemplateVersion, type WorkType,
} from "./model";
import { readTemplate, saveTemplate, type Template } from "./read";
import { useRegion } from "../../settings/region/use-region";
import type { Stamp } from "../../settings/region/region";

const PATH = "/ustanova/predlozak-rada";

const versionLine = (v: TemplateVersion, date: Stamp["date"]) => t.versionOf.replace("{n}", String(v.version)).replace("{date}", date(v.effectiveFrom));

const styleName = (style: CitationStyleId | null) => (style === null ? t.citationFromInstitution : t.citationStyles[style]);
const STYLE_OPTIONS = [{ value: "", label: t.citationFromInstitution }, ...CITATION_STYLES.map((id) => ({ value: id, label: t.citationStyles[id] }))];

const historyColumns = (date: Stamp["date"]): DataTableColumn<TemplateVersion>[] => [
  { id: "version", header: t.colVersion, cell: (v) => v.version, numeric: true, rowHeader: true },
  { id: "from", header: t.colFrom, cell: (v) => date(v.effectiveFrom) },
  { id: "title", header: t.colTitlePage, cell: (v) => v.titlePage.map((f) => t.titleFields[f]).join(", ") },
  { id: "count", header: t.colSections, cell: (v) => v.sections.length, numeric: true },
];

function Current({ version }: { version: TemplateVersion | null }) {
  const { date } = useRegion("hr");
  if (version === null) return <Card level={2} title={t.currentHeading}><p className={fields.message}>{t.noVersion}</p></Card>;
  return (
    <Card level={2} title={t.currentHeading}>
      <div className={fields.fields}>
        <p className={fields.message}>{versionLine(version, date)}</p>
        <h3>{t.titlePageHeading}</h3>
        {version.titlePage.length === 0 ? <p>{t.titlePageNone}</p> : <ul>{version.titlePage.map((f) => <li key={f}>{t.titleFields[f]}</li>)}</ul>}
        <h3>{t.sectionsHeading}</h3>
        {version.sections.length === 0 ? <p>{t.noSections}</p> : (
          <ol>{version.sections.map((s, i) => <li key={i}>{s.title}, {s.hint === "" ? t.noHint : s.hint}</li>)}</ol>
        )}
        <p className={fields.message}>{t.citationHeading}: {styleName(version.citationStyle)}</p>
      </div>
    </Card>
  );
}
const refused = ({ status }: Refusal) => (status === 409 ? t.stale : status === 422 ? t.invalid : undefined);

/** The form for the next version, over the version in force. After a 409 it keeps the draft and saves over the new version. */
function TemplateForm({ workType, current, actions, available }: { workType: WorkType; available: readonly string[]; current: TemplateVersion | null; actions: ActionList<Template> }) {
  const [editing, setEditing] = useState<Editing>(() => ({ base: current, draft: draftOf(current), conflicts: [] }));
  const { draft, conflicts } = editing;
  if (editing.base?.version !== current?.version) setEditing(rebase(editing, current));
  const choices = STYLE_OPTIONS.filter(({ value }) => !readOnlyCitationStyle(value, available));
  const style = draft.citationStyle;
  const readOnly = style !== null && readOnlyCitationStyle(style, available);
  const [errors, setErrors] = useState<DraftErrors>({ rows: {} });
  const [hint, setHint] = useState<string | null>(null);
  const { base } = useHost();
  // A saved form starts over from the new version, so it is locked from the send to the reread list.
  const locked = actions.busy || actions.refreshing;

  const edit = (next: Draft, remaining = conflicts) => {
    setEditing({ base: current, draft: next, conflicts: remaining });
    setErrors({ rows: {} });
    setHint(null);
  };
  const patch = (key: number, part: Partial<DraftSection>) =>
    edit({ ...draft, sections: draft.sections.map((s) => (s.key === key ? { ...s, ...part } : s)) });

  const save = async () => {
    if (locked || readOnly || conflicts.length > 0) return;
    const found = checkDraft(draft);
    setErrors(found);
    if (!isValid(found)) return;
    if (!changed(current, draft)) { setHint(t.noChange); return; }
    const saved = await actions.act(() => settleWrite(() => saveTemplate(workType, current?.version ?? 0, draft, available)), {
      done: (r) => t.saved.replace("{n}", String(r.body.version)), unconfirmed: t.unconfirmed, refused,
    });
    if (saved?.kind === "refused" && saved.status === 401) goToSignIn(appHref(base, PATH));
  };

  const summary = [
    ...(errors.form === undefined ? [] : [t.errors[errors.form]]),
    ...Object.values(errors.rows).flatMap((row) => [row.title, row.hint].flatMap((code) => (code === undefined ? [] : [t.errors[code]]))),
  ];
  const last = draft.sections.length - 1;
  return (
    <>
      <div role="group" aria-label={t.formHeading} className={fields.fields}>
        {summary.length > 0 && (
          <div role="alert">
            <p>{t.errorSummary}</p>
            <ul>{[...new Set(summary)].map((m) => <li key={m}>{m}</li>)}</ul>
          </div>
        )}
        <Card level={2} title={t.titlePageHeading}>
          <fieldset disabled={locked} className={`${fields.group} ${fields.fields}`}>
            <legend>{t.titlePageHeading}</legend>
            {TITLE_FIELDS.map((field) => (
              <Checkbox key={field} label={t.titleFields[field]} checked={draft.titlePage.includes(field)}
                onChange={(e) => edit({ ...draft, titlePage: withField(draft.titlePage, field, e.target.checked) })} />
            ))}
          </fieldset>
        </Card>
        <Card level={2} title={t.sectionsHeading}>
          <div className={fields.fields}>
            {draft.sections.length === 0 && <p>{t.noSections}</p>}
            {draft.sections.map((s, i) => {
              const row = errors.rows[s.key];
              const n = String(i + 1);
              return (
                <fieldset key={s.key} disabled={locked} className={`${fields.subgroup} ${fields.fields}`}>
                  <legend>{t.section.replace("{n}", n)}</legend>
                  <TextField label={t.sectionTitle} value={s.title} error={row?.title === undefined ? undefined : t.errors[row.title]} onChange={(e) => patch(s.key, { title: e.target.value })} />
                  <TextField label={t.sectionHint} hint={t.sectionHintHint} value={s.hint} error={row?.hint === undefined ? undefined : t.errors[row.hint]} onChange={(e) => patch(s.key, { hint: e.target.value })} />
                  <div className={fields.actions}>
                    <Button tone="quiet" disabled={i === 0} onClick={() => edit({ ...draft, sections: move(draft.sections, i, -1) })}>{t.moveUp.replace("{n}", n)}</Button>
                    <Button tone="quiet" disabled={i === last} onClick={() => edit({ ...draft, sections: move(draft.sections, i, 1) })}>{t.moveDown.replace("{n}", n)}</Button>
                    <Button tone="quiet" onClick={() => edit({ ...draft, sections: draft.sections.filter((x) => x.key !== s.key) })}>{t.remove.replace("{n}", n)}</Button>
                  </div>
                </fieldset>
              );
            })}
            <div className={fields.actions}>
              <Button tone="secondary" disabled={locked || draft.sections.length >= MAX_SECTIONS} onClick={() => edit({ ...draft, sections: [...draft.sections, emptySection()] })}>{t.add}</Button>
            </div>
            {draft.sections.length >= MAX_SECTIONS && <p className={fields.message}>{t.maxReached}</p>}
          </div>
        </Card>
        <Card level={2} title={t.formHeading}>
          <div className={fields.fields}>
            <Select
              label={t.citationHeading} hint={readOnly ? t.citationReadOnly : t.citationHint} value={style ?? ""} disabled={locked}
              options={readOnly ? [{ value: style, label: styleName(style), disabled: true }, ...choices] : choices}
              onChange={(e) => {
                const value = e.target.value;
                if (!choices.some((option) => option.value === value)) return;
                edit({ ...draft, citationStyle: styleOf(value) });
              }}
            />
            {conflicts.map((part) => {
              const remaining = conflicts.filter((key) => key !== part);
              const label = { titlePage: t.titlePageHeading, sections: t.sectionsHeading, citationStyle: t.citationHeading }[part];
              return (
                <fieldset key={part} disabled={locked} className={fields.group}>
                  <legend>{label}</legend>
                  <p>{t.conflict}</p>
                  <div className={fields.actions}>
                    <Button tone="quiet" onClick={() => edit(draft, remaining)}>{t.keepEdit}</Button>
                    <Button tone="quiet" onClick={() => edit({ ...draft, [part]: draftOf(current)[part] }, remaining)}>{t.takeCurrent}</Button>
                  </div>
                </fieldset>
              );
            })}
            <div className={fields.actions}>
              <Button disabled={readOnly || conflicts.length > 0} busy={locked} onClick={() => void save()}>{actions.busy ? t.saving : t.save}</Button>
              <Button tone="quiet" disabled={locked} onClick={() => edit(draftOf(current), [])}>{t.reset}</Button>
            </div>
            {hint !== null && <p role="status" className={fields.message}>{hint}</p>}
          </div>
        </Card>
      </div>
    </>
  );
}
/** The template of one type of work: reads and saves over institution.work-template-second.get/.put; a 409 reloads the version in force and keeps the draft. */
function TypeEditor({ workType, onBusy }: { workType: WorkType; onBusy: (busy: boolean) => void }) {
  const { date } = useRegion("hr");
  const { base } = useHost();
  const actions = useActionList(() => readTemplate(workType));
  const { list, busy, formKey, refresh } = actions;
  const available = useCitationChoices(list.kind === "ok" ? workType : null);

  useEffect(() => onBusy(busy), [busy, onBusy]);

  useEffect(() => {
    if (list.kind === "signedOut") goToSignIn(appHref(base, PATH));
  }, [list, base]);

  const content = () => {
    if (list.kind === "loading") return <Card level={2} title={t.currentHeading}><p role="status">{t.loading}</p></Card>;
    // 401: only the redirect to the sign-in above, no text on the page (A3).
    if (list.kind === "signedOut") return null;
    if (list.kind === "denied") return <DeniedState title={t.deniedTitle} backLabel={t.backToOwn} backHref={appHref(base, "/ustanova/pregled")} />;
    if (list.kind !== "ok") {
      return <LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: () => void refresh() }} />;
    }
    return (
      <>
        <Current version={list.value.current} />
        <TemplateForm
          key={formKey}
          workType={workType}
          available={available}
          current={list.value.current}
          actions={actions}
        />
        {list.value.versions.length > 0 && (
          <Card level={2} title={t.historyHeading}>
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

/** WEB-V17-TEMPLATE-ADMIN: the administrator picks a type of work and edits its template (title page, sections, citation style). */
export default function WorkTemplatePage() {
  const [workType, setWorkType] = useState<WorkType>(WORK_TYPES[0]);
  // Another type replaces the editor, and with it the answer to a save that is still on its way.
  const [busy, setBusy] = useState(false);
  return (
    <div className={fields.fields}>
      <p>{t.lead}</p>
      <Card level={2} title={t.chooseHeading}>
        <Select
          label={t.workTypeLabel} value={workType} disabled={busy}
          options={WORK_TYPES.map((value) => ({ value, label: t.workTypes[value] }))}
          onChange={(e) => { if (isWorkType(e.target.value)) setWorkType(e.target.value); }}
        />
      </Card>
      <TypeEditor key={workType} workType={workType} onBusy={setBusy} />
    </div>
  );
}
