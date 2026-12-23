"use client";

import { useEffect, useState } from "react";

import { OglLead } from "../../../../packages/app/src/host/editor/ogl-naredbe-b/OglRow";
import { OglField, OglModal, OglNote } from "../ogl-modal/OglModal";
import { readInstitutionCitationSettings, type InstitutionCitationSettings } from "./institution-citation-settings";
import { workPartsMessages as t } from "./messages.hr";

/** The sample's "Stil citiranja" (app.js `citationStyle`): the profile, the form of the citations and a note. The institution sets
    the style, so the select is locked and there is nothing to apply. */
export function EditorCitationSettings({ onClose }: { onClose: () => void }) {
  const [settings, setSettings] = useState<InstitutionCitationSettings | null>(null);
  useEffect(() => {
    let live = true;
    void readInstitutionCitationSettings().then((value) => { if (live) setSettings(value); });
    return () => { live = false; };
  }, []);
  const style = settings?.kind === "settings" ? t.citationStyles.get(settings.styleId) ?? settings.styleId : "";
  return (
    <OglModal title={t.citationTitle} onClose={onClose}>
      {settings === null && <p role="status">{t.loadingSettings}</p>}
      {settings?.kind === "unavailable" && <p role="alert">{t.settingsUnavailable}</p>}
      {settings?.kind === "settings" && <>
        <OglLead title={t.profile}>{settings.profileId === "fpzg-opci-akademski-rad" ? t.defaultProfile : settings.profileId ?? t.profileUnavailable}</OglLead>
        <OglField name={t.citationForm}>
          <select disabled value={style} aria-describedby="citation-style-note"><option value={style}>{style}</option></select>
        </OglField>
        <div id="citation-style-note" data-style-note=""><OglNote>{settings.styleId === "fpzg" ? `${t.styleByInstitution} ${t.fpzgInPilot}` : t.styleByInstitution}</OglNote></div>
        {!settings.formattingStyle && <p role="status">{t.unsupportedStyle}</p>}
      </>}
    </OglModal>
  );
}
