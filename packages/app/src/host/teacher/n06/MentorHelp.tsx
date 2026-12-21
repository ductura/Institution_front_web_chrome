"use client";

import { useEffect, useState } from "react";
import { readAssignmentVersion } from "@/client/teacher-assignment";
import { OglInfoBox, oglStyles } from "@/components/editor/ogl-dialog/parts";
import { appHref } from "@/components/shell/nav";
import { DEFAULT_STAMP } from "../../settings/region/region";
import { useHost } from "../../context";
import type { ShortcutPlatform } from "../../shared/platform/shortcut-platform";
import { useShortcutPlatform } from "../../shared/platform/use-shortcut-platform";
import { noticeLines } from "../publish/notice-preview";
import { WORK_TYPES } from "../work/review/model";
import { revisionDueText, type Facts } from "./model";
import s from "./mentor-help.module.css";

export type HelpTopic = "instructions" | "requirements" | "guide" | "shortcuts";
type Props = { topic: HelpTopic; submitted: boolean; facts: Facts };

function Assignment({ topic, facts }: Pick<Props, "topic" | "facts">) {
  const { base } = useHost();
  const { assignmentId, receipt, revisionDue } = facts;
  const deadlines = topic === "requirements" && <>
    {receipt && <OglInfoBox title={`Rok na potvrdi predaje V${receipt.version}`}>
      {DEFAULT_STAMP.deadline(receipt.dueAt)}</OglInfoBox>}
    {revisionDue && <OglInfoBox title={`Dorada, ${revisionDue.round}. krug`}>
      {revisionDueText(revisionDue)}</OglInfoBox>}
  </>;
  const [read, setRead] = useState<Awaited<ReturnType<typeof readAssignmentVersion>> | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void readAssignmentVersion(assignmentId).then(
      result => { if (active) setRead(result); },
      () => { if (active) setRead({ kind: "unavailable" }); },
    );
    return () => { active = false; };
  }, [assignmentId, attempt]);

  if (!read) return <p role="status">Učitavanje zadatka…</p>;
  if (read.kind !== "ready") return <div className={s.content}>
    <p role="alert">{read.kind === "signedOut" ? "Prijavi se ponovno za pregled zadatka." : "Podaci o zadatku nisu dostupni."}</p>
    {read.kind === "unavailable" && <button className={oglStyles.soft} type="button" onClick={() => {
      setRead(null);
      setAttempt(n => n + 1);
    }}>Pokušaj ponovno</button>}
    {read.kind !== "signedOut" && deadlines}
  </div>;
  // The assignment route returns the current brief, not the one pinned to a past submission.
  const task = read.value;
  return <div className={s.content}>
    <OglInfoBox title={task.title}>{WORK_TYPES[task.workType]}. Trenutačna verzija zadatka {task.versionNo}</OglInfoBox>
    {topic === "instructions" ? <div>
      <strong>Uputa studentima</strong>
      <p className={s.instructions}>{task.instructions.trim() || "Uputa nije zadana."}</p>
    </div> : <>
      <dl className={s.rows}>
        {noticeLines(task).map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
      </dl>
      {deadlines}
    </>}
    <a className={`${oglStyles.primary} ${s.link}`} href={appHref(base, `/nastavnik/zadatak/${encodeURIComponent(assignmentId)}/uredi`)}
      target="_blank" rel="noopener noreferrer">Uredi zadatak u novoj kartici</a>
  </div>;
}

const common = [
  ["Komentar uz tekst", "Označi dio rada i odaberi „Komentar”. Na mobitelu oznaku prilagodi povlačenjem ručica."],
  ["Plan dorade", "Pregledaj otvorene komentare i odaberi koje želiš uključiti u plan."],
];

function guide(submitted: boolean) {
  return [
    submitted
      ? ["Pregled predaje", "Provjeri broj verzije iznad rada. Za pregled razlika odaberi „Usporedba”."]
      : ["Čitanje nacrta", "U sadržaju rada odaberi poglavlje. Student može nastaviti pisati dok čitaš."],
    ...common,
    submitted
      ? ["Povrat na doradu", "Prije slanja provjeri predaju, uputu i rok. Ako se predaja promijeni, ponovno pregledaj rad."]
      : ["Prikaz studenta", "Odaberi „Student” za prikaz bez mentorskih alata. Ponovnim odabirom vraćaš se na svoj prikaz."],
  ];
}

type ShortcutRow = readonly [label: string, detail: string];

function shortcuts(submitted: boolean): readonly ShortcutRow[] {
  const roleRows: readonly ShortcutRow[] = submitted ? [
    ["Mod + K", "Pronađi u radu"],
    ["Alt K", "Kriteriji, ako su dostupni"],
    ["Alt G", "Radna ocjena, ako je dostupna"],
  ] : [
    ["Mod + \\", "Sadržaj rada"],
    ["Mod + Shift + \\", "Desna ploča"],
    ["Mod + .", "Uključi ili isključi fokus"],
  ];
  return [
    ...roleRows,
    ["?", "Tipkovni prečaci dok je fokus na gumbu Mentorski alati"],
    ["Mod + /", "Tipkovni prečaci izvan polja za unos"],
    ["Esc", "Zatvori dijalog ili izađi iz fokusa"],
  ];
}

function CommandKey() {
  return <span role="img" aria-label="Command" title="Command">⌘</span>;
}

function ShortcutKey({ label, platform }: { label: string; platform: ShortcutPlatform }) {
  if (!label.startsWith("Mod")) return label;
  const suffix = label.slice(3);
  if (platform === "windows") return <>Ctrl{suffix}</>;
  if (platform === "macos") return <><CommandKey />{suffix}</>;
  return <>Ctrl / <CommandKey />{suffix}</>;
}

function ShortcutHelp({ submitted }: { submitted: boolean }) {
  const platform = useShortcutPlatform();
  return <dl className={s.shortcutRows}>
    {shortcuts(submitted).map(([label, detail]) => <div key={label}>
      <dt><ShortcutKey label={label} platform={platform} /></dt><dd>{detail}</dd>
    </div>)}
  </dl>;
}

export function MentorHelp({ topic, submitted, facts }: Props) {
  if (topic === "instructions" || topic === "requirements") {
    return <Assignment key={facts.assignmentId} facts={facts} topic={topic} />;
  }
  if (topic === "shortcuts") return <ShortcutHelp submitted={submitted} />;
  return <div className={s.content}>
    {guide(submitted).map(([label, detail]) => <OglInfoBox key={label} title={label}>{detail}</OglInfoBox>)}
  </div>;
}
