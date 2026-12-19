"use client";

import { useEffect, useState, type FormEvent } from "react";

import {
  Button, Card, DATE_FORMATS, formatDate, formatNumber, isUiLocale, KeyValueList, Select, TIME_FORMATS, UI_LOCALES, weekOf,
  type UiLocale,
} from "@ductura/ui";

import fields from "../../shared/form/form-fields.module.css";
import { useLocale } from "../../../i18n";
import type { PersonalStore } from "../personal/store";
import { usePersonalSetting } from "../personal/use-personal-setting";
import { DEFAULT_REGION, oneOf, REGION_KEYS, TIME_ZONES, WEEK_STARTS, zoneLabel } from "./region";
import { useRegion } from "./use-region";
import styles from "./region-settings.module.css";

/** A fixed instant for the choices and the deadline example: 21. 11. 2026., 23:59 in Zagreb. */
const SAMPLE_DEADLINE = "2026-11-21T22:59:00Z";
const SAMPLE_NUMBER = 1234567.5;

type Status = { readonly tone: "status" | "alert"; readonly text: string } | null;

/** The interface language (WEB-1804): saved on the server, shown at once without a new sign-in. */
function LanguageForm() {
  const { locale, server, setLocale, app } = useLocale();
  const l = app.profile.language;
  const [chosen, setChosen] = useState<UiLocale>(locale);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  // The saved language may arrive after the page: the choice follows it until the person picks one.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!touched) setChosen(locale);
  }, [locale, touched]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setStatus(null);
    const saved = await setLocale(chosen);
    setSaving(false);
    // After a failed save the choice stays, so trying again sends the same language.
    if (saved.kind === "saved") setTouched(false);
    if (saved.kind === "signedOut") setStatus({ tone: "alert", text: l.signedOut });
    else if (saved.kind === "failed") setStatus({ tone: "alert", text: l.failed });
    // The confirmation is read in the new language, from the catalogue it now shows.
    else setStatus({ tone: "status", text: "saved" });
  };

  return (
    <form className={fields.fields} onSubmit={(event) => void save(event)}>
      <Select
        label={l.label}
        hint={l.hint}
        value={chosen}
        options={UI_LOCALES.map((value) => ({ value, label: l.options[value] }))}
        onChange={(event) => {
          if (isUiLocale(event.target.value)) {
            setChosen(event.target.value);
            setTouched(true);
          }
        }}
      />
      <div className={fields.actions}>
        <Button type="submit" busy={saving}>{saving ? l.saving : l.save}</Button>
      </div>
      {status === null ? null : <p role={status.tone}>{status.text === "saved" ? l.saved : status.text}</p>}
      {server === "failed" && status === null ? <p role="status">{l.loadFailed}</p> : null}
    </form>
  );
}

/** One region key: the choice is saved on the server at once and shown only once the server kept it. */
function RegionChoice<V extends string>({ settingKey, label, values, fallback, names, store }: {
  settingKey: string; label: string; values: readonly V[]; fallback: V; names: (value: V) => string; store?: PersonalStore;
}) {
  const r = useLocale().app.profile.region;
  const view = usePersonalSetting(settingKey, fallback, store);
  const value = oneOf(values, view.value, fallback);
  const error = view.problem === null ? undefined : view.problem === "signedOut" ? r.signedOut : r.failed;
  return (
    <Select
      label={label}
      value={value}
      hint={view.locked ? r.locked : undefined}
      error={error}
      busy={view.saving}
      disabled={view.locked}
      options={values.map((v) => ({ value: v, label: names(v) }))}
      onChange={(event) => {
        const next = values.find((v) => v === event.target.value);
        if (next !== undefined && next !== value) void view.save(next);
      }}
    />
  );
}

/**
 * POST-WEB-REGIJA: "Jezik i regija" in the profile. The language as before
 * (WEB-1804), then the zone, the date and time shapes and the first day of the
 * week, kept on the person's account, and a preview of today in them.
 */
export function RegionSettings({ store }: { store?: PersonalStore }) {
  const { locale, app } = useLocale();
  const r = app.profile.region;
  const format = useRegion(locale, store);
  // Today is read after mount, so the server render and the first browser frame agree.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => setNow(Date.now()), []);
  const week = now === null ? null : weekOf(now, format.region.weekStart, format.region.timeZone);
  const day = (date: Date) => formatDate(date, locale, { timeZone: "UTC", dateFormat: format.region.dateFormat });

  return (
    <Card level={2} title={r.heading}>
      <p>{r.hint}</p>
      <LanguageForm />
      <div className={`${fields.fields} ${styles.choices}`}>
        <RegionChoice settingKey={REGION_KEYS.timeZone} label={r.timeZone} values={TIME_ZONES} fallback={DEFAULT_REGION.timeZone}
          names={(v) => zoneLabel(v, locale)} store={store} />
        <RegionChoice settingKey={REGION_KEYS.dateFormat} label={r.dateFormat} values={DATE_FORMATS} fallback={DEFAULT_REGION.dateFormat}
          names={(v) => formatDate(SAMPLE_DEADLINE, locale, { dateFormat: v })} store={store} />
        <RegionChoice settingKey={REGION_KEYS.timeFormat} label={r.timeFormat} values={TIME_FORMATS} fallback={DEFAULT_REGION.timeFormat}
          names={(v) => r.timeFormats[v]} store={store} />
        <RegionChoice settingKey={REGION_KEYS.weekStart} label={r.weekStart} values={WEEK_STARTS} fallback={DEFAULT_REGION.weekStart}
          names={(v) => r.weekStarts[v]} store={store} />
      </div>
      <h3 className={styles.preview}>{r.preview.heading}</h3>
      <KeyValueList items={[
        { id: "today", label: r.preview.today, value: now === null ? app.host.loading : format.dateTime(now) },
        { id: "week", label: r.preview.week, value: week === null ? app.host.loading : `${day(week.first)} – ${day(week.last)}` },
        { id: "deadline", label: r.preview.deadline, value: format.deadline(SAMPLE_DEADLINE) },
        { id: "number", label: r.preview.number, value: formatNumber(SAMPLE_NUMBER, locale) },
      ]} />
    </Card>
  );
}
