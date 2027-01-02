"use client";

import { useLocale } from "../../../i18n";
import { accessibilityAidNoteEn } from "./messages.en";
import { accessibilityAidNote } from "./messages.hr";

/** OC-216: accessibility aids are not generative AI; an English interface gets the sentence in English too. */
export default function AidNote() {
  const { locale } = useLocale();
  return (
    <>
      <p role="note">{accessibilityAidNote}</p>
      {locale === "en" ? <p role="note" lang="en">{accessibilityAidNoteEn}</p> : null}
    </>
  );
}
