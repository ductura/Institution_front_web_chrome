"use client";

import { useEffect, useState, type FormEvent } from "react";

import { Button, Card, formatDateTime, formatNumber, isUiLocale, KeyValueList, PageFrame, Select, UI_LOCALES, type UiLocale } from "@ductura/ui";

import { readSession } from "../../../../../src/client/api.ts";
import { appHref } from "../../../../../src/components/shell/nav.ts";

import { useHost } from "../../../src/host/context";
import fields from "../../../src/host/shared/form/form-fields.module.css";
import { unavailableNotificationSettings, useLocale, type NotificationSettingsPort } from "../../../src/i18n";
import { NotificationSettingsForm } from "../../../src/host/shell/notifications/NotificationSettingsForm";
import { ProfileFaceSettings } from "../../../src/host/settings/profile/ProfileFaceSettings";
import { DisplaySettings } from "../../../src/host/settings/display/DisplaySettings";
import { SecondFactorSettings } from "../../../src/host/account/SecondFactorSettings";

/** A fixed instant and number for the preview: the same on every device (21. 11. 2026., 14:05 in Zagreb). */
const SAMPLE_INSTANT = "2026-11-21T13:05:00Z";
const SAMPLE_NUMBER = 1234567.5;

type Status = { readonly tone: "status" | "alert"; readonly text: string } | null;

/**
 * Profile settings (WEB-1804, M11.5, D-70): the interface language, saved on
 * the server and shown at once without a new sign-in; how dates and numbers
 * read in it; the name from AAI@EduHr (read only); and the in-app
 * notification settings behind their port.
 */
export function ProfileSettings({ notifications = unavailableNotificationSettings }: { notifications?: NotificationSettingsPort }) {
  const { locale, server, setLocale, app } = useLocale();
  const { base } = useHost();
  const p = app.profile;
  const [chosen, setChosen] = useState<UiLocale>(locale);
  const [saving, setSaving] = useState(false);
  const [languageStatus, setLanguageStatus] = useState<Status>(null);
  const [name, setName] = useState<string | null | undefined>(undefined);

  // The saved language may arrive after the page: the choice follows it until the person picks one.
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (!touched) setChosen(locale);
  }, [locale, touched]);

  useEffect(() => {
    let live = true;
    void readSession().then((read) => {
      if (live) setName(read.kind === "signedIn" ? read.session.displayName : null);
    });
    return () => {
      live = false;
    };
  }, []);

  const saveLanguage = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setLanguageStatus(null);
    const saved = await setLocale(chosen);
    setSaving(false);
    // After a failed save the choice stays, so trying again sends the same language.
    if (saved.kind === "saved") setTouched(false);
    if (saved.kind === "signedOut") setLanguageStatus({ tone: "alert", text: p.language.signedOut });
    else if (saved.kind === "failed") setLanguageStatus({ tone: "alert", text: p.language.failed });
    // The confirmation is read in the new language, from the catalogue it now shows.
    else setLanguageStatus({ tone: "status", text: "saved" });
  };

  const statusLine = (status: Status, savedText: string) => status === null ? null : (
    <p role={status.tone}>{status.text === "saved" ? savedText : status.text}</p>
  );

  return (
    <section className="page">
      <PageFrame title={p.title} lede={p.intro}>

        <Card level={2} title={p.language.heading}>
          <form className={fields.fields} onSubmit={(event) => void saveLanguage(event)}>
            <Select
              label={p.language.label}
              hint={p.language.hint}
              value={chosen}
              options={UI_LOCALES.map((value) => ({ value, label: p.language.options[value] }))}
              onChange={(event) => {
                if (isUiLocale(event.target.value)) {
                  setChosen(event.target.value);
                  setTouched(true);
                }
              }}
            />
            <div className={fields.actions}>
              <Button type="submit" busy={saving}>{saving ? p.language.saving : p.language.save}</Button>
            </div>
            {statusLine(languageStatus, p.language.saved)}
            {server === "failed" && languageStatus === null ? <p role="status">{p.language.loadFailed}</p> : null}
          </form>
        </Card>

        <Card level={2} title={p.format.heading}>
          <p>{p.format.hint}</p>
          <KeyValueList items={[
            { id: "date", label: p.format.date, value: formatDateTime(SAMPLE_INSTANT, locale) },
            { id: "number", label: p.format.number, value: formatNumber(SAMPLE_NUMBER, locale) },
          ]} />
        </Card>

        {/* STU-POSTAVKE-PRIKAZA: text size, theme, motion, contrast and spacing, kept in this browser. */}
        <DisplaySettings />

        <Card level={2} title={p.name.heading}>
          <KeyValueList items={[{ id: "name", label: p.name.label, value: name === undefined ? app.host.loading : name ?? p.name.none }]} />
          <p>{p.name.hint}</p>
          {/* DIZ-IZBORNIK-ULAZI: what happens with the person's data, also from the profile, not only from the foot. */}
          <p><a href={appHref(base, "/moja-prava")}>{app.pages.myRights}</a></p>
        </Card>

        {/* WEB-POSTAVKE-PROFIL: the state and the picture shown at the avatar of the shell. */}
        <ProfileFaceSettings />

        {/* IDE-2FA-WEB-LOGIKA: switching the second factor on, and new recovery codes. */}
        <SecondFactorSettings />

        <div id="postavke-obavijesti">
          <Card level={2} title={p.notifications.heading}>
            <NotificationSettingsForm notifications={notifications} />
          </Card>
        </div>
      </PageFrame>
    </section>
  );
}

