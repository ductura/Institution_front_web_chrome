"use client";

import { useEffect, useState, type ReactNode } from "react";

import { Card, KeyValueList, PageFrame } from "@ductura/ui";

import { readSession } from "../../../../../src/client/api.ts";
import { appHref } from "../../../../../src/components/shell/nav.ts";

import { useHost } from "../../../src/host/context";
import { useLocale, type NotificationSettingsPort } from "../../../src/i18n";
import { NotificationSettingsForm } from "../../../src/host/shell/notifications/NotificationSettingsForm";
import { StudentSettingsLinks, StudentSettingsSection } from "../../../src/host/settings/profile/StudentSettingsLinks";
import { CalendarFeedSettings } from "../../../src/host/settings/calendar/CalendarFeedSettings";
import { ProfileFaceSettings } from "../../../src/host/settings/profile/ProfileFaceSettings";
import { DisplaySettings } from "../../../src/host/settings/display/DisplaySettings";
import { RegionSettings } from "../../../src/host/settings/region/RegionSettings";
import { ViewDefaultsSettings } from "../../../src/host/settings/views/ViewDefaultsSettings";
import { TeachingDefaultsSettings } from "../../../src/host/settings/teaching/TeachingDefaultsSettings";
import { ShortcutsSettings } from "../../../src/host/settings/shortcuts/ShortcutsSettings";
import { shellRole } from "../../../src/routes";
import type { ShellRole } from "../../../../../src/components/shell/nav.ts";
import { SecondFactorSettings } from "../../../src/host/account/SecondFactorSettings";

/**
 * Profile settings (WEB-1804, M11.5, D-70): the language and region
 * (POST-WEB-REGIJA); the name from AAI@EduHr (read only); and the in-app
 * notification settings behind their port.
 */
export function ProfileSettings({ notifications }: { notifications?: NotificationSettingsPort }) {
  const { app } = useLocale();
  const { base, role: hostRole } = useHost();
  const student = hostRole === "student";
  const section = (id: string, content: ReactNode) => student
    ? <StudentSettingsSection id={id}>{content}</StudentSettingsSection>
    : id === "postavke-obavijesti" ? <div id={id}>{content}</div> : content;
  const p = app.profile;
  const [name, setName] = useState<string | null | undefined>(undefined);
  const [role, setRole] = useState<ShellRole | null>(null);

  useEffect(() => {
    let live = true;
    void readSession().then((read) => {
      if (!live) return;
      setName(read.kind === "signedIn" ? read.session.displayName : null);
      setRole(read.kind === "signedIn" ? shellRole(read.session.role ?? null) : null);
    });
    return () => {
      live = false;
    };
  }, []);

  return (
    <section className="page">
      <PageFrame title={p.title} lede={p.intro}>
        {student && <StudentSettingsLinks />}

        {/* POST-WEB-REGIJA: the language, the zone, the date and time shapes and the first day of the week. */}
        {section("postavke-regija", <RegionSettings />)}

        {/* POST-WEB-ZADANI-PRIKAZI-IZGLED: the page after sign-in and the default views of the lists. */}
        {section("postavke-prikazi", <ViewDefaultsSettings role={role} />)}

        {/* STU-KALENDAR-VEZA-WEB: the standing calendar link; students only. */}
        {student ? section("postavke-kalendar", <CalendarFeedSettings />) : null}

        {/* POST-WEB-NASTAVNIK-ZADANO-IZGLED: the teacher's defaults for a new assignment, the review and notices. */}
        {role === "teacher" ? <TeachingDefaultsSettings /> : null}

        {/* POST-WEB-PRECACI-IZGLED: the shell's keyboard shortcuts, on or off, single key and layout. */}
        {section("postavke-precaci", <ShortcutsSettings />)}

        {/* STU-POSTAVKE-PRIKAZA: text size, theme, motion, contrast and spacing, kept in this browser. */}
        {section("postavke-izgled", <DisplaySettings />)}

        {section("postavke-ime", <Card level={2} title={p.name.heading}>
          <KeyValueList items={[{ id: "name", label: p.name.label, value: name === undefined ? app.host.loading : name ?? p.name.none }]} />
          <p>{p.name.hint}</p>
          {/* DIZ-IZBORNIK-ULAZI: what happens with the person's data, also from the profile, not only from the foot. */}
          <p><a href={appHref(base, "/moja-prava")}>{app.pages.myRights}</a></p>
        </Card>)}

        {/* WEB-POSTAVKE-PROFIL: the state and the picture shown at the avatar of the shell. */}
        {section("postavke-profil", <ProfileFaceSettings />)}

        {/* IDE-2FA-WEB-LOGIKA: switching the second factor on, and new recovery codes. */}
        {section("postavke-potvrda", <SecondFactorSettings />)}

        {section("postavke-obavijesti", (
          <Card level={2} title={p.notifications.heading}>
            <NotificationSettingsForm notifications={notifications} />
          </Card>
        ))}
      </PageFrame>
    </section>
  );
}
