"use client";

import { Button, Card, Checkbox, DataTable, Select, Tag, type DataTableColumn } from "@ductura/ui";
import { useId, useState } from "react";

import { messagesHr } from "@/lib/i18n/messages.hr";

import { rulesMessages as t } from "./messages.hr";
import {
  AI_POLICIES, AI_PURPOSES, PROFILES, changesOf, checkDraft, currentOf, draftOf, errorsOf, publishRule, readRules,
  type AiPurpose, type DraftChange, type FieldErrors, type RuleDraft, type RuleRow, type RuleVersion, type WorkType,
} from "./rules";
import styles from "./rules.module.css";
import { useActionList, type ActionList, type ListRead } from "../../shared/actions/action-list";
import { ActionResult } from "../../shared/actions/ActionResult";
import { settleWrite, type Refusal } from "../../shared/actions/write-outcome";
import { useRegion } from "../../settings/region/use-region";
import type { Stamp } from "../../settings/region/region";

const copy = messagesHr.facultyRuleVersions;
const workTypes = messagesHr.teacher.assignment.workTypes;

const purposesText = (purposes: readonly AiPurpose[]) =>
  purposes.length === 0 ? t.diffNoPurposes : AI_PURPOSES.filter((p) => purposes.includes(p)).map((p) => copy.purposeLabels[p]).join(", ");

/** The label of a field's value, as the administrator reads it. */
function valueText(change: Pick<DraftChange, "field">, value: DraftChange["after"] | null): string {
  if (value === null) return t.diffNew;
  switch (change.field) {
    case "aiPolicy": return copy.policies[value as RuleDraft["aiPolicy"]];
    case "aiPurposes": return purposesText(value as readonly AiPurpose[]);
    case "evidenceProfile": return copy.profiles[value as RuleDraft["evidenceProfile"]];
    case "importAllowed": return value ? t.yes : t.no;
  }
}

const fieldLabel = { aiPolicy: t.aiPolicy, aiPurposes: t.aiPurposes, evidenceProfile: t.evidenceProfile, importAllowed: t.importAllowed } as const;
const refused = ({ status }: Refusal) => (status === 409 ? t.stale : status === 422 ? t.invalid : undefined);

async function readList(): Promise<ListRead<readonly RuleRow[]>> {
  const answer = await readRules();
  return answer.kind === "ready" ? { kind: "ok", value: answer.rules } : answer;
}

const historyColumns = (date: Stamp["date"]): DataTableColumn<RuleVersion>[] => [
  { id: "version", header: copy.colVersion, cell: (v) => v.versionNo, numeric: true, rowHeader: true },
  { id: "published", header: copy.colPublished, cell: (v) => date(v.publishedAt) },
  { id: "origin", header: copy.colOrigin, cell: (v) => copy.origins[v.origin] },
  { id: "ai", header: copy.colAi, cell: (v) => copy.policies[v.aiPolicy] },
  { id: "purposes", header: copy.purposes, cell: (v) => purposesText(v.aiPurposes) },
  { id: "profile", header: copy.profile, cell: (v) => copy.profiles[v.evidenceProfile] },
  { id: "uvoz", header: copy.importLabel, cell: (v) => (v.importAllowed ? copy.importValues.yes : copy.importValues.no) },
];

const diffColumns: DataTableColumn<DraftChange>[] = [
  { id: "field", header: t.diffField, cell: (c) => fieldLabel[c.field], rowHeader: true },
  { id: "before", header: t.diffBefore, cell: (c) => valueText(c, c.before) },
  { id: "after", header: t.diffAfter, cell: (c) => valueText(c, c.after) },
];

/** One work type: the version in force, its history (read only) and the form for the next version. */
function WorkTypeRules({ row, actions }: { row: RuleRow; actions: ActionList<readonly RuleRow[]> }) {
  const { date } = useRegion("hr");
  const current = currentOf(row);
  const ids = useId();
  const [draft, setDraft] = useState<RuleDraft>(() => draftOf(current));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [reviewed, setReviewed] = useState(false);
  // The form starts over from the published version, so it is locked from the send to the reread list.
  const busy = actions.busy || actions.refreshing;
  const changes = changesOf(current, draft);
  const edit = (next: Partial<RuleDraft>) => {
    setDraft((d) => ({ ...d, ...next }));
    setReviewed(false);
    setErrors({});
  };

  const review = () => {
    const found = checkDraft(draft, t);
    setErrors(found);
    setReviewed(Object.keys(found).length === 0);
  };
  const publish = async () => {
    const result = await actions.act(() => settleWrite(() => publishRule(row.workType, current?.versionNo ?? null, draft)), {
      done: (r) => t.published.replace("{n}", String(r.body.versionNo)), unconfirmed: t.unconfirmed, refused,
    });
    if (result?.kind !== "refused") return;
    setErrors(errorsOf(result, t.invalidFields));
    // After a 409 the version in force is another one, and after a 422 the values change: the difference is reviewed again.
    if (result.status === 409 || result.status === 422) setReviewed(false);
  };

  const messages = Object.values(errors);
  return (
    <>
      <Card level={2} title={t.currentHeading}>
        {current === null ? <p>{t.noVersion}</p> : (
          <>
            <p className={styles.meta}>
              <span>{copy.version.replace("{n}", String(current.versionNo))}</span>
              <span>{copy.publishedOn.replace("{date}", date(current.publishedAt))}</span>
              <Tag>{t.readOnlyVersion}</Tag>
            </p>
            <dl className={styles.kv}>
              <dt>{copy.aiPolicy}</dt><dd>{copy.policies[current.aiPolicy]}</dd>
              <dt>{copy.purposes}</dt><dd>{purposesText(current.aiPurposes)}</dd>
              <dt>{copy.profile}</dt><dd>{copy.profiles[current.evidenceProfile]}</dd>
              <dt>{copy.importLabel}</dt><dd>{current.importAllowed ? copy.importValues.yes : copy.importValues.no}</dd>
            </dl>
          </>
        )}
      </Card>

      {row.versions.length > 0 && (
        <Card level={2} title={t.historyHeading}>
          <DataTable
            caption={t.historyLabel.replace("{workType}", workTypes[row.workType])}
            columns={historyColumns(date)}
            rows={[...row.versions].sort((a, b) => b.versionNo - a.versionNo)}
            rowKey={(v) => String(v.versionNo)}
            empty={t.noVersion}
          />
        </Card>
      )}

      <Card level={2} title={t.formHeading}>
        <p>{t.formLead}</p>
        <div role="group" aria-label={t.formHeading} className={styles.form}>
          {messages.length > 0 && (
            <div role="alert" className={styles.summary}>
              <p>{t.errorSummary}</p>
              <ul>{messages.map((m) => <li key={m}>{m}</li>)}</ul>
            </div>
          )}
          <Select
            label={t.aiPolicy}
            value={draft.aiPolicy}
            disabled={busy}
            options={AI_POLICIES.map((value) => ({ value, label: copy.policies[value] }))}
            error={errors.aiPolicy}
            onChange={(event) => edit({ aiPolicy: event.target.value as RuleDraft["aiPolicy"] })}
          />
          <fieldset className={styles.fieldset} disabled={busy} aria-describedby={errors.aiPurposes === undefined ? undefined : `${ids}-purposes-error`}>
            <legend>{t.aiPurposes}</legend>
            <p className={styles.hint}>{t.aiPurposesHint}</p>
            {AI_PURPOSES.map((purpose) => (
              <Checkbox
                key={purpose}
                label={copy.purposeLabels[purpose]}
                checked={draft.aiPurposes.includes(purpose)}
                onChange={(event) => edit({
                  aiPurposes: event.target.checked ? [...draft.aiPurposes, purpose] : draft.aiPurposes.filter((p) => p !== purpose),
                })}
              />
            ))}
            {errors.aiPurposes !== undefined && <p id={`${ids}-purposes-error`} className={styles.error}>{errors.aiPurposes}</p>}
          </fieldset>
          <Select
            label={t.evidenceProfile}
            value={draft.evidenceProfile}
            disabled={busy}
            options={PROFILES.map((value) => ({ value, label: copy.profiles[value] }))}
            error={errors.evidenceProfile}
            onChange={(event) => edit({ evidenceProfile: event.target.value as RuleDraft["evidenceProfile"] })}
          />
          <Checkbox label={t.importAllowed} checked={draft.importAllowed} disabled={busy} onChange={(event) => edit({ importAllowed: event.target.checked })} />
          <div className={styles.actions}>
            <Button tone="quiet" disabled={busy} onClick={review}>{t.review}</Button>
            <Button tone="quiet" disabled={busy} onClick={() => { setDraft(draftOf(current)); setErrors({}); setReviewed(false); }}>{t.reset}</Button>
          </div>
        </div>

        {reviewed && (
          <section aria-labelledby={`${ids}-diff`} className={styles.diff}>
            <h3 id={`${ids}-diff`}>{current === null ? t.diffHeadingFirst : t.diffHeading.replace("{n}", String(current.versionNo))}</h3>
            {changes.length === 0 ? <p role="status">{t.diffNone}</p> : (
              <>
                <DataTable caption={t.diffHeading.replace("{n}", String(current?.versionNo ?? 0))} columns={diffColumns} rows={changes} rowKey={(c) => c.field} empty={t.diffNone} />
                <Button busy={busy} onClick={() => void publish()}>{busy ? t.publishing : t.publish}</Button>
              </>
            )}
          </section>
        )}
      </Card>
    </>
  );
}

/** A-04: the faculty rule versions and the form for a new one. Every call goes through src/client. */
export default function RulesPage() {
  const actions = useActionList(readList);
  const { list, formKey, refresh } = actions;
  const [workType, setWorkType] = useState<WorkType>("seminar_paper");

  const content = () => {
    if (list.kind === "loading") return <Card level={2} title={t.title}><p role="status">{t.loading}</p></Card>;
    if (list.kind === "denied" || list.kind === "signedOut") return <Card level={2} title={t.title}><p role="alert">{t.denied}</p></Card>;
    if (list.kind !== "ok") {
      return (
        <Card level={2} title={t.title}>
          <p role="alert">{t.unavailable}</p>
          <Button onClick={() => void refresh()}>{t.retry}</Button>
        </Card>
      );
    }
    const row = list.value.find((r) => r.workType === workType) ?? { workType, versions: [] };
    return (
      <>
        <Card level={2} title={t.title}>
        <p>{t.lead}</p>
        <Select
          label={t.workType}
          value={workType}
          disabled={actions.busy}
          options={Object.entries(workTypes).map(([value, label]) => ({ value, label }))}
          onChange={(event) => { setWorkType(event.target.value as WorkType); actions.clear(); }}
        />
        </Card>
        {/* a published rule resets the form to the version in force; a 409 or a failed reread keeps the draft */}
        <WorkTypeRules key={`${row.workType}:${formKey}`} row={row} actions={actions} />
      </>
    );
  };
  return <><ActionResult actions={actions} />{content()}</>;
}
