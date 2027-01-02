"use client";

import {AccountDetails,accountDetails,type Detail} from "../../../src/host/account/AccountDetails";
import {ReleaseNotes} from "../../../src/host/account/ReleaseNotes";
import { InstallApp } from "../../../src/host/shared/install/InstallApp";
import { useEffect, useState } from "react";

import { readSession } from "../../../../../src/client/api.ts";
import { appHref } from "../../../../../src/components/shell/nav.ts";

import { useHost } from "../../../src/host/context";
import { useLocale, type NotificationSettingsPort } from "../../../src/i18n";
import { QuietHoursSettings } from "../../../src/host/shell/notifications/QuietHoursSettings";
import { DigestSettings } from "../../../src/host/shell/notifications/DigestSettings";
import { NotificationSettingsForm } from "../../../src/host/shell/notifications/NotificationSettingsForm";
import { Pane } from "../../../src/host/settings/pane/Pane";
import { SettingsDesk, type SettingsSection } from "../../../src/host/settings/pane/SettingsDesk";
import pane from "../../../src/host/settings/pane/settings.module.css";
import { CalendarFeedSettings } from "../../../src/host/settings/calendar/CalendarFeedSettings";
import { ProfileFaceSettings } from "../../../src/host/settings/profile/ProfileFaceSettings";
import { DisplaySettings } from "../../../src/host/settings/display/DisplaySettings";
import { RegionSettings } from "../../../src/host/settings/region/RegionSettings";
import { ViewDefaultsSettings } from "../../../src/host/settings/views/ViewDefaultsSettings";
import { TeachingDefaultsSettings } from "../../../src/host/settings/teaching/TeachingDefaultsSettings";
import { ShortcutsSettings } from "../../../src/host/settings/shortcuts/ShortcutsSettings";
import { LookPage } from "../../../src/host/student/look/Look";
import { offersStaffEnrol } from "../../../src/host/student/enrol/staff-entry";
import { enrolText } from "../../../src/host/student/enrol/messages.hr";
import { shellRole } from "../../../src/routes";
import type { ShellRole } from "../../../../../src/components/shell/nav.ts";
import { PersonalTools } from "../../../src/host/account/PersonalTools";
import { SecondFactorSettings } from "../../../src/host/account/SecondFactorSettings";

/**
 * Profile settings (WEB-1804, M11.5, D-70): one page for every role, an index and one open section. A role gets only
 * its own sections: the calendar link is the student's, the defaults for a new assignment the teacher's.
 */
type InlineProfile = { section: string | null; name: string | null };
export function ProfileSettings({ notifications, inline }: { notifications?: NotificationSettingsPort; inline?: InlineProfile }) {
  const { app } = useLocale();
  const { base, role: hostRole, accounts = [] } = useHost();
  const p = app.profile;
  const [sessionName, setName] = useState<string | null | undefined>(undefined);
  const [sessionRole, setRole] = useState<ShellRole | null>(null);
  const role = inline ? hostRole : sessionRole;
  const name = inline ? inline.name : sessionName;
  const embedded = !!inline;
  const [secondFactor, setSecondFactor] = useState(false);

  useEffect(() => {
    if (embedded) return;
    let live = true;
    void readSession().then((read) => {
      if (!live) return;
      setName(read.kind === "signedIn" ? read.session.displayName : null);
      setRole(read.kind === "signedIn" ? shellRole(read.session.role ?? null) : null);
    });
    return () => {
      live = false;
    };
  }, [embedded]);

  const sections: SettingsSection[] = [
        // The name from AAI@EduHr (read only), the picture and the state shown at the avatar of the shell.
        { id: "postavke-ime", label: p.index.person, content: (
          <Pane title={p.index.person}>
            {inline?.section==="postavke-vidljivost"&&<p>Ovdje možeš promijeniti fotografiju i status dostupnosti. Odabir publike za pojedina polja nije dostupan.</p>}
            <ProfileFaceSettings compact={embedded} initials={initialsOf(name)}>
              <strong>{name === undefined ? app.host.loading : name ?? p.name.none}</strong>
              {/* DIZ-IZBORNIK-ULAZI: what happens with the person's data, also from the profile. */}
              <p>{p.name.hint} <a href={appHref(base, "/moja-prava")}>{app.pages.myRights}</a>
                {/* IDN-17: a quiet way for staff who also study; a student has the page in the menu. */}
                {offersStaffEnrol(hostRole, accounts) ? <><br /><a href={appHref(base, "/student/upis-u-kolegij")}>{enrolText.staffEntry}</a></> : null}
              </p>
            </ProfileFaceSettings>
          </Pane>
        ) },
        { id: "sigurnost-podaci", label: "Sigurnost i podaci", content: <PersonalTools /> },
        { id: "pomoc-novosti", label: "Pomoć i novosti", content: <Pane title="Pomoć i novosti">
          <p><a href={appHref(base, "/moje-prijave")}>Moje prijave problema</a></p>
          <p><a href={appHref(base, "/pomoc")}>Pomoć</a></p>
          {role && <p><a href={appHref(base, role==="teacher"?"/nastavnik/upute":role==="admin"?"/ustanova/upute":"/kako-radi")}>Upute</a></p>}
          <ReleaseNotes/>
          <InstallApp/>
        </Pane> },
        { id: "postavke-regija", label: p.region.heading, content: <RegionSettings /> },
        { id: "postavke-izgled", label: p.display.heading, content: <DisplaySettings /> },
        { id: "postavke-prikazi", label: p.views.heading, content: <ViewDefaultsSettings role={role} /> },
        ...(role === "teacher" ? [{ id: "postavke-nastava", label: p.teaching.heading, content: <TeachingDefaultsSettings /> }] : []),
        { id: "postavke-obavijesti", label: p.notifications.heading, content: (
          <Pane title={p.notifications.heading}><div className={pane.notices}><NotificationSettingsForm notifications={notifications} alone={embedded} /></div></Pane>
        ) },
        ...(hostRole === "student" ? [{ id: "postavke-kalendar", label: p.index.calendar, content: <CalendarFeedSettings /> }] : []),
        { id: "postavke-precaci", label: p.shortcuts.heading, content: <ShortcutsSettings /> },
        { id: "postavke-potvrda", label: p.index.secondFactor, empty: !secondFactor, content: <SecondFactorSettings onShown={setSecondFactor} /> },
  ];
  if (inline) {
    sections.push(
      ...(Object.keys(accountDetails) as Detail[]).map(id=>({
        id:"postavke-"+id,label:accountDetails[id],content:<AccountDetails id={id} name={inline.name}/>
      })),
      {id:"postavke-tisina",label:"Tihi sati",content:<QuietHoursSettings />},
      {id:"postavke-sazetak",label:"Sažetak obavijesti",content:<DigestSettings />},
      {id:"postavke-privatnost",label:"Izvoz podataka",content:<PersonalTools section="privacy" />},
      {id:"postavke-sesije",label:"Aktivne sesije",content:<PersonalTools section="sessions" />},
    );
    // Lay out both frequent destinations before the first selection. Other forms
    // run their own effects only when requested, inside the existing host.
    const active=inline.section==="postavke-vidljivost"?"postavke-ime":inline.section;
    return <div className={pane.inlineProfile}>
      {sections.filter(({id}) => id === "postavke-ime" || id === "postavke-prikazi" || id === inline.section)
        .map(row => <div key={row.id} inert={row.id !== active}>
          {row.content}
          {row.empty && <p role="status">Dodatna potvrda nije dostupna za ovaj račun.</p>}
        </div>)}
    </div>;
  }
  return (
    <LookPage title={p.title} sub={p.intro}>
      <SettingsDesk label={p.title} all={p.index.all} sections={sections} />
    </LookPage>
  );
}

const initialsOf = (name: string | null | undefined) => (name ?? "").split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toLocaleUpperCase("hr")).join("");
