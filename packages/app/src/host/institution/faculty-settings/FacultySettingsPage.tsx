"use client";

import { ActionRow, Button, Card, Dialog, LinkArrow, Notice } from "@ductura/ui";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { messagesHr } from "@/lib/i18n/messages.hr";
import { appHref } from "@/components/index";
import { goToSignIn } from "@/client/api";

import { useHost } from "../../context";
import { ExamTermProposals } from "../faculty-exam-terms/ExamTermProposals";
import { FacultyExamTermForm } from "../faculty-exam-terms/FacultyExamTermForm";
import { proposalMessages } from "../faculty-exam-terms/messages.hr";
import { MESSAGES_HR as examTerms } from "../faculty-exam-terms/model";
import { RhythmUnits } from "../rhythm-units/RhythmUnits";
import { defaultsMessages } from "../institution-config/messages.defaults.hr";
import { facultySettingsMessages as t } from "./messages.hr";
import { readThesisFormsPart, readThesisSettingsPart, summariseThesisForms, type ThesisSettings } from "./thesis-read";
import { saveThesisSettings } from "./thesis-write";
import {
  readRetentionPart, readRulesPart, readThresholdsPart, summariseRetention, summariseRules, summariseThresholds, type Part,
} from "./read";
import { useRegion } from "../../settings/region/use-region";
import type { Stamp } from "../../settings/region/region";

const origins = messagesHr.facultyRuleVersions.origins;
const examTermsTitle = examTerms.title;
const refusal = { signedOut: t.signedOut, denied: t.denied, unavailable: t.unavailable } as const;

/** One card over one read; a failed read shows its own error and retry, the other cards stay. */
function Panel<T>({ title, read, link, children }: {
  title: string; read: () => Promise<Part<T>>; link?: { path: string; label: string }; children: (value: T) => ReactNode;
}) {
  const { base } = useHost();
  const [part, setPart] = useState<Part<T> | null>(null);
  const load = useCallback(() => {
    setPart(null);
    void read().then(setPart);
    // `read` is a module function, stable across renders.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load]);
  useEffect(() => {
    if (part?.kind === "signedOut") goToSignIn(appHref(base, "/ustanova/postavke-fakulteta"));
  }, [part, base]);
  if (part === null) return <Card level={2} title={title} busy />;
  if (part.kind !== "ready") {
    return (
      <>
        <Card level={2} title={title} error={refusal[part.kind]} />
        {part.kind === "unavailable" && <ActionRow><Button tone="secondary" onClick={load}>{t.retry}</Button></ActionRow>}
      </>
    );
  }
  return (
    <Card level={2} title={title}>
      {children(part.value)}
      {link !== undefined && <p><a href={appHref(base, link.path)}>{link.label}<LinkArrow /></a></p>}
    </Card>
  );
}

/** The one writable setting: the switch is changed only after the dialog's confirmation, and the outcome is said either way. */
function ThesisSettingsBody({ initial }: { initial: ThesisSettings }) {
  const { date } = useRegion("hr");
  const { base } = useHost();
  const [current, setCurrent] = useState(initial);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  const [done, setDone] = useState<string | null>(null);
  // Held from the click until the check-read has finished, so a second save never overlaps the first one's read-back.
  const busy = useRef(false);
  const target = !current.mentorConsentRequired;
  const run = async () => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setProblem(undefined);
    try {
      await attempt();
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const attempt = async () => {
    const out = await saveThesisSettings(target);
    if (out.kind === "saved") {
      setCurrent(out.value);
      setAsking(false);
      setDone(out.value.mentorConsentRequired ? t.thesisSettings.savedOn : t.thesisSettings.savedOff);
    } else if (out.kind === "signedOut") {
      goToSignIn(appHref(base, "/ustanova/postavke-fakulteta"));
    } else if (out.kind === "unavailable") {
      // The answer may have been lost after the server applied the change: read it back before saying anything.
      const again = await readThesisSettingsPart();
      if (again.kind !== "ready") setProblem(t.thesisSettings.unconfirmed);
      else {
        setCurrent(again.value);
        if (again.value.mentorConsentRequired === target) { setAsking(false); setDone(target ? t.thesisSettings.savedOn : t.thesisSettings.savedOff); }
        else setProblem(t.thesisSettings.failed);
      }
    } else {
      setProblem(out.kind === "denied" ? t.denied : t.thesisSettings.invalid);
    }
  };
  return (
    <>
      <p>{current.mentorConsentRequired ? t.thesisSettings.consentOn : t.thesisSettings.consentOff}</p>
      <p>{current.changedAt === null ? t.thesisSettings.neverChanged : t.thesisSettings.changed(date(current.changedAt))}</p>
      <p>{t.thesisSettings.note}</p>
      {done !== null && <Notice tone="info"><span role="status">{done}</span></Notice>}
      <ActionRow><Button tone="secondary" onClick={() => { setDone(null); setProblem(undefined); setAsking(true); }}>{t.thesisSettings.change}</Button></ActionRow>
      <Dialog open={asking} title={t.thesisSettings.dialogTitle} dismissible={!saving} error={problem}
        onClose={() => setAsking(false)}
        actions={<>
          <Button tone="secondary" onClick={() => { if (!saving) setAsking(false); }} aria-disabled={saving || undefined}>{t.thesisSettings.cancel}</Button>
          <Button busy={saving} onClick={() => void run()}>{saving ? t.thesisSettings.saving : target ? t.thesisSettings.confirmOn : t.thesisSettings.confirmOff}</Button>
        </>}>
        <p>{target ? t.thesisSettings.dialogOn : t.thesisSettings.dialogOff}</p>
      </Dialog>
    </>
  );
}

/** NF-7 OA-2: the administrator's one place for the faculty's settings; four cards read, the thesis switch and the rhythm switch per faculty are saved. */
export default function FacultySettingsPage() {
  const { date } = useRegion("hr");
  const { base } = useHost();
  return (
    <>
      <p>{t.lead}</p>
      <p><a href={appHref(base, "/ustanova/pravila-ai")}>Pravila umjetne inteligencije<LinkArrow /></a></p>
      <Panel title={t.rules.title} read={readRulesPart} link={{ path: "/ustanova/pravila-fakulteta", label: t.rules.link }}>
        {(rows) => {
          const sum = summariseRules(rows);
          return (
            <>
              <p>{sum.latest === null ? t.rules.none : t.rules.count(sum.published, sum.total)}</p>
              {sum.latest !== null && <p>{t.rules.changed(date(sum.latest.publishedAt), origins[sum.latest.origin])}</p>}
            </>
          );
        }}
      </Panel>
      <Panel title={t.thresholds.title} read={readThresholdsPart} link={{ path: "/ustanova/pragovi-podrijetla", label: t.thresholds.link }}>
        {(rows) => {
          const sum = summariseThresholds(rows);
          return <p>{sum.set === 0 ? t.thresholds.none : t.thresholds.count(sum.set, sum.total)}</p>;
        }}
      </Panel>
      <Panel title={t.retention.title} read={readRetentionPart} link={{ path: "/ustanova/cuvanje-podataka", label: t.retention.link }}>
        {(rows) => {
          const sum = summariseRetention(rows);
          return (
            <>
              <p>{t.retention.count(sum.decided, sum.total)}</p>
              {sum.awaiting && <p>{t.retention.awaiting}</p>}
            </>
          );
        }}
      </Panel>
      <Panel title={t.forms.title} read={readThesisFormsPart}>
        {(rows) => {
          const sum = summariseThesisForms(rows);
          return (
            <>
              <p>{rows.length === 0 ? t.forms.none : t.forms.count(sum.active, sum.total)}</p>
              {rows.length > 0 && (
                <ul>
                  {rows.map((row) => (
                    <li key={row.code}>
                      {row.title} ({row.code}): {t.forms.version(row.version)}, {row.active ? t.forms.active : t.forms.withdrawn}, {t.forms.published(date(row.publishedAt))}
                      {" "}{t.forms.forTypes}: {row.workTypes.map((w) => t.forms.workTypes[w]).join(", ")}.
                    </li>
                  ))}
                </ul>
              )}
              <p>{t.forms.note}</p>
            </>
          );
        }}
      </Panel>
      <Panel title={t.thesisSettings.title} read={readThesisSettingsPart}>
        {(value) => <ThesisSettingsBody initial={value} />}
      </Panel>
      <Card level={2} title={examTermsTitle}><FacultyExamTermForm /></Card>
      <Card level={2} title={proposalMessages.title}><ExamTermProposals /></Card>
      <RhythmUnits />
      <p><a href={appHref(base, "/ustanova/postavke-fakulteta/zadane-vrijednosti")}>{defaultsMessages.title}<LinkArrow /></a></p>
      <p><a href={appHref(base, "/ustanova/postavke-fakulteta/asistent")}>{t.assistant.title}<LinkArrow /></a></p>
    </>
  );
}
