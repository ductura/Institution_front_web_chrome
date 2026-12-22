"use client";

import { Button, Card, Checkbox, DataTable, LinkArrow, Select, Tag, type DataTableColumn } from "@ductura/ui";
import { useId, useState } from "react";

import { appHref } from "@/components/index";
import { useHost } from "../../context";

import { configMessages as t } from "./messages.config.hr";
import {
  WORK_LANGUAGES, checkConfig, configChanges, draftOf, newestOf, publishConfig, readConfig,
  type ConfigChange, type ConfigDraft, type ConfigErrors, type ConfigState, type ConfigVersion, type WorkLanguage,
} from "./config";
import styles from "./rules.module.css";
import { useActionList, type ActionList } from "../../shared/actions/action-list";
import { ActionResult } from "../../shared/actions/ActionResult";
import type { Refusal } from "../../shared/actions/write-outcome";
import { useRegion } from "../../settings/region/use-region";
import type { Stamp } from "../../settings/region/region";

const languagesText = (value: readonly WorkLanguage[] | WorkLanguage | null): string =>
  value === null ? t.diffNew : typeof value === "string" ? t.languages[value] : value.map((l) => t.languages[l]).join(", ");

const historyColumns = (date: Stamp["date"]): DataTableColumn<ConfigVersion>[] => [
  { id: "version", header: t.colVersion, cell: (v) => v.version, numeric: true, rowHeader: true },
  { id: "from", header: t.colEffective, cell: (v) => date(v.effectiveFrom) },
  { id: "languages", header: t.workLanguages, cell: (v) => languagesText(v.rules.workLanguages) },
  { id: "default", header: t.defaultWorkLanguage, cell: (v) => languagesText(v.rules.defaultWorkLanguage) },
];
const diffColumns: DataTableColumn<ConfigChange>[] = [
  { id: "field", header: t.diffField, cell: (c) => (c.field === "workLanguages" ? t.workLanguages : t.defaultWorkLanguage), rowHeader: true },
  { id: "before", header: t.diffBefore, cell: (c) => languagesText(c.before) },
  { id: "after", header: t.diffAfter, cell: (c) => languagesText(c.after) },
];

const refused = ({ status }: Refusal) => (status === 409 ? t.stale : status === 422 ? t.invalid : undefined);

function ConfigForm({ current, versions, actions }: {
  current: ConfigVersion | null; versions: readonly ConfigVersion[]; actions: ActionList<ConfigState>;
}) {
  const { date } = useRegion("hr");
  const { base } = useHost();
  const ids = useId();
  const [draft, setDraft] = useState<ConfigDraft>(() => draftOf(current));
  const [errors, setErrors] = useState<ConfigErrors>({});
  const [reviewed, setReviewed] = useState(false);
  // The form starts over from the published version, so it is locked from the send to the reread list.
  const busy = actions.busy || actions.refreshing;
  const changes = configChanges(current, draft);
  const edit = (next: Partial<ConfigDraft>) => { setDraft((d) => ({ ...d, ...next })); setReviewed(false); setErrors({}); };

  const review = () => {
    const found = checkConfig(draft, t);
    setErrors(found);
    setReviewed(Object.keys(found).length === 0);
  };
  const publish = async () => {
    const result = await actions.act(() => publishConfig(current?.version ?? null, draft), {
      done: (r) => t.published.replace("{n}", String(r.body.version)), unconfirmed: t.unconfirmed, refused,
    });
    // After a 409 the version in force is another one, and after a 422 the values change: the difference is reviewed again.
    if (result?.kind === "refused" && (result.status === 409 || result.status === 422)) setReviewed(false);
  };
  const messages = Object.values(errors);
  return (
    <>
      <Card level={2} title={t.currentHeading}>
        {current === null ? <p>{t.noVersion}</p> : (
          <>
            <p className={styles.meta}>
              <span>{t.version.replace("{n}", String(current.version))}</span>
              <span>{t.effectiveFrom.replace("{date}", date(current.effectiveFrom))}</span>
              <Tag>{t.readOnlyVersion}</Tag>
            </p>
            <dl className={styles.kv}>
              <dt>{t.citationStyle}</dt><dd><a href={appHref(base, "/ustanova/postavke-fakulteta/zadane-vrijednosti")}>{t.citationStyleLink}<LinkArrow /></a></dd>
              <dt>{t.workLanguages}</dt><dd>{languagesText(current.rules.workLanguages)}</dd>
              <dt>{t.defaultWorkLanguage}</dt><dd>{languagesText(current.rules.defaultWorkLanguage)}</dd>
            </dl>
          </>
        )}
      </Card>
      {versions.length > 0 && (
        <Card level={2} title={t.historyHeading}>
          <DataTable caption={t.historyCaption} columns={historyColumns(date)} rows={[...versions].sort((a, b) => b.version - a.version)} rowKey={(v) => String(v.version)} empty={t.noVersion} />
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
          <fieldset className={styles.fieldset} disabled={busy} aria-describedby={errors.workLanguages === undefined ? undefined : `${ids}-languages-error`}>
            <legend>{t.workLanguages}</legend>
            <p className={styles.hint}>{t.workLanguagesHint}</p>
            {WORK_LANGUAGES.map((language) => (
              <Checkbox
                key={language}
                label={t.languages[language]}
                checked={draft.workLanguages.includes(language)}
                onChange={(event) => edit({ workLanguages: event.target.checked ? [...draft.workLanguages, language] : draft.workLanguages.filter((l) => l !== language) })}
              />
            ))}
            {errors.workLanguages !== undefined && <p id={`${ids}-languages-error`} className={styles.error}>{errors.workLanguages}</p>}
          </fieldset>
          <Select
            label={t.defaultWorkLanguage}
            value={draft.defaultWorkLanguage}
            disabled={busy}
            options={WORK_LANGUAGES.map((value) => ({ value, label: t.languages[value] }))}
            error={errors.defaultWorkLanguage}
            onChange={(event) => edit({ defaultWorkLanguage: event.target.value as WorkLanguage })}
          />
          <div className={styles.actions}>
            <Button tone="quiet" disabled={busy} onClick={review}>{t.review}</Button>
            <Button tone="quiet" disabled={busy} onClick={() => { setDraft(draftOf(current)); setErrors({}); setReviewed(false); }}>{t.reset}</Button>
          </div>
        </div>
        {reviewed && (
          <section aria-labelledby={`${ids}-diff`} className={styles.diff}>
            <h3 id={`${ids}-diff`}>{current === null ? t.diffHeadingFirst : t.diffHeading.replace("{n}", String(current.version))}</h3>
            {changes.length === 0 ? <p role="status">{t.diffNone}</p> : (
              <>
                <DataTable caption={t.diffHeading.replace("{n}", String(current?.version ?? 0))} columns={diffColumns} rows={changes} rowKey={(c) => c.field} empty={t.diffNone} />
                <Button busy={busy} onClick={() => void publish()}>{busy ? t.publishing : t.publish}</Button>
              </>
            )}
          </section>
        )}
      </Card>
    </>
  );
}

/** OPE-R08: the institution's work languages, versioned (OPE-16). The citation style is the `citation.style` setting (D-298), so it is linked here. Every call goes through src/client. */
export default function ConfigPage() {
  const actions = useActionList(() => readConfig());
  const { list, formKey, refresh } = actions;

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
    const { current, versions } = list.value;
    return (
      <>
        <Card level={2} title={t.title}><p>{t.lead}</p></Card>
        {/* a published version resets the form to the version in force; a 409 or a failed reread keeps the draft */}
        <ConfigForm key={formKey} current={current ?? newestOf(versions)} versions={versions} actions={actions} />
      </>
    );
  };
  return <><ActionResult actions={actions} />{content()}</>;
}
