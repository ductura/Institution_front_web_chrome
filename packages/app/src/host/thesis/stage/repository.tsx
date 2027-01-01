"use client";

// NF-S-REPOZITORIJ-WEB: "Pripremi za repozitorij", shown to the student only after the defense. It reads the
// package through the contract, shows the metadata and the gaps, lets the student choose a licence or an
// embargo, and downloads the PDF and the metadata file. The second version of the package (ED-NOV-02) brings the
// saved details in every language, the access and the submitted attachments; then nothing is chosen here. A read that fails is never "empty" (B-6).
import { useState } from "react";

import { goToSignIn } from "@/client/api";
import { Button, Select, TextField } from "@ductura/ui";

import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import { pdfBytes, readRepositoryPackage, type RepositoryPackage, type RepositoryPackageRead } from "../../../../../../src/client/repository-package";
import { pagedHr } from "../../editor/paged/messages.hr";
import { useRegion } from "../../settings/region/use-region";
import { detailsHr } from "../repository-details/messages.hr";
import { RepositoryAttachments, type ReadFile } from "./repository-attachments";
import { checkChoice, gapsOf, isSecond, LICENCES, metadataFile, type Access, type Licence } from "./repository-model";
import { repositoryHr as t } from "./repository-messages.hr";
import styles from "./repository.module.css";

type Read = (documentId: string) => Promise<RepositoryPackageRead>;
type Save = (blob: Blob, filename: string) => void;
const todayZagreb = (): string => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zagreb" }).format(new Date());

function Metadata({ pkg }: { pkg: RepositoryPackage }) {
  const region = useRegion("hr");
  const m = pkg.metadata;
  const row = (label: string, value: string | null | undefined) => (
    <li key={label}><strong>{label}</strong>: {value === null || value === undefined || value === "" ? t.missing : value}</li>
  );
  const languageName = (code: string) => detailsHr.languages[code] ?? code;
  const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? "");
  const details = isSecond(pkg) ? pkg.details : null;
  const other = <T extends { readonly language: string }>(items: readonly T[] | undefined) => (items ?? []).filter((i) => i.language !== m.language);
  const access = details?.access ?? null;
  const accessText = () => {
    if (access === null) return null;
    if (access.kind === "open") return t.licences[access.licence];
    // Noon, so that no time zone moves the calendar date.
    const date = region.date(`${access.until}T12:00:00Z`);
    return access.licence === null ? fill(t.savedAccess.embargo, { date }) : fill(t.savedAccess.later, { date, licence: t.licences[access.licence] });
  };
  const committee = m.committee.map((c) => {
    const name = c.name === null ? t.unnamed : `${c.name.givenName} ${c.name.familyName}`;
    return `${name} (${t.roles[c.role as keyof typeof t.roles] ?? c.role})`;
  }).join(", ");
  return (
    <section aria-label={t.metadataTitle}>
      <h4>{t.metadataTitle}</h4>
      <ul>
        {row(t.fields.title, m.title)}
        {row(t.fields.creator, m.creator)}
        {row(t.fields.advisor, m.advisor)}
        {row(t.fields.committee, committee)}
        {row(t.fields.date, m.date === null ? null : region.dateTime(m.date))}
        {row(t.fields.type, m.type === null ? null : pagedHr.workTypes[m.type])}
        {row(t.fields.publisher, m.publisher)}
        {row(t.fields.language, m.language === null ? null : languageName(m.language))}
        {row(t.fields.subject, m.subject.join(", "))}
        {row(t.fields.description, m.description)}
        {other(details?.titles).map((i) => row(fill(detailsHr.titleOf, { language: languageName(i.language) }), i.text))}
        {other(details?.abstracts).map((i) => row(fill(detailsHr.abstractOf, { language: languageName(i.language) }), i.text))}
        {other(details?.keywords).map((i) => row(fill(detailsHr.keywordsOf, { language: languageName(i.language) }), i.words.join(", ")))}
        {details?.funding ? row(t.funding, details.funding) : null}
        {details?.statement ? row(t.statement, details.statement) : null}
        {details === null ? null : row(t.accessLabel, accessText())}
      </ul>
    </section>
  );
}

export function RepositoryPackageView({ pkg, save = downloadBlob, today = todayZagreb, file }: { pkg: RepositoryPackage; save?: Save; today?: () => string; file?: ReadFile }) {
  const second = isSecond(pkg);
  const [access, setAccess] = useState<Access>("open");
  const [licence, setLicence] = useState<Licence>("cc-by");
  const [until, setUntil] = useState("");
  const [problem, setProblem] = useState<keyof typeof t.problems | null>(null);
  const [note, setNote] = useState<{ tone: "status" | "alert"; text: string } | null>(null);

  // In the first version the choice below closes the gap about the licence; in the second the saved details do.
  const gaps = gapsOf(pkg).flatMap((g) => (g === "licence" ? (second ? ["access"] : []) : g in t.gaps ? [g] : []));
  const choose = () => {
    const checked = checkChoice({ access, licence, embargoUntil: until }, today());
    if (!checked.ok) { setProblem(checked.problem); setNote(null); return null; }
    setProblem(null);
    return checked.choice;
  };

  const downloadMetadata = () => {
    const choice = choose();
    if (choice === null) return;
    save(new Blob([metadataFile(pkg, choice)], { type: "application/json;charset=utf-8" }), "metapodaci.json");
    setNote({ tone: "status", text: t.downloaded });
  };
  const downloadPdf = () => {
    const choice = choose();
    if (choice === null) return;
    const bytes = pdfBytes(pkg.pdf.pdfBase64);
    if (bytes === null) { setNote({ tone: "alert", text: t.downloadFailed }); return; }
    save(new Blob([bytes.buffer as ArrayBuffer], { type: "application/pdf" }), pkg.pdf.filename);
    setNote({ tone: "status", text: t.downloaded });
  };

  return (
    <div className={styles.package} data-testid="repository-package">
      <Metadata pkg={pkg} />
      {gaps.length > 0 ? (
        <section aria-label={t.gapsTitle}>
          <h4>{t.gapsTitle}</h4>
          <ul>{gaps.map((g) => <li key={g}>{t.gaps[g as keyof typeof t.gaps]}</li>)}</ul>
        </section>
      ) : null}
      <form onSubmit={(e) => e.preventDefault()}>
        {second ? null : <Select label={t.accessLabel} name="access" value={access} onChange={(e) => { setAccess(e.target.value as Access); setProblem(null); }}
          options={(["open", "embargo"] as const).map((a) => ({ value: a, label: t.access[a] }))} />}
        {second ? null : access === "open" ? (
          <Select label={t.licenceLabel} name="licence" value={licence} onChange={(e) => setLicence(e.target.value as Licence)}
            options={LICENCES.map((l) => ({ value: l, label: t.licences[l] }))} />
        ) : (
          <TextField label={t.embargoLabel} hint={t.embargoHint} type="date" name="embargoUntil" value={until}
            onChange={(e) => { setUntil(e.target.value); setProblem(null); }} error={problem === null ? undefined : t.problems[problem]} />
        )}
        <Button type="button" onClick={downloadPdf}>{t.downloadPdf}</Button>
        <Button type="button" tone="secondary" onClick={downloadMetadata}>{t.downloadMetadata}</Button>
      </form>
      {note !== null ? <p role={note.tone === "alert" ? "alert" : "status"}>{note.text}</p> : null}
      {second ? <RepositoryAttachments items={pkg.attachments} save={save} file={file} /> : null}
      <section aria-label={t.howTitle}>
        <h4>{t.howTitle}</h4>
        <ol>{t.how.map((step) => <li key={step}>{step}</li>)}</ol>
      </section>
    </div>
  );
}

/** The student's block under the stage: only after the defense, and only a button until the package is asked for. */
export function RepositorySection({ documentId, read = readRepositoryPackage as Read, save, today, file }: { documentId: string; read?: Read; save?: Save; today?: () => string; file?: ReadFile }) {
  const [state, setState] = useState<{ kind: "idle" | "loading" } | RepositoryPackageRead>({ kind: "idle" });
  const load = async () => {
    setState({ kind: "loading" });
    const r = await read(documentId);
    if (r.kind === "signed-out") { goToSignIn(window.location.pathname); return; }
    setState(r);
  };
  return (
    <section aria-label={t.title} data-testid="repository-section" className={styles.repository}>
      <h3>{t.title}</h3>
      <p>{state.kind === "ready" && isSecond(state.value) ? t.introSecond : t.intro}</p>
      {state.kind === "ready" ? <RepositoryPackageView pkg={state.value} save={save} today={today} file={file} /> : null}
      {state.kind === "ready" && !isSecond(state.value) ? null : (
        <Button type="button" tone={state.kind === "ready" ? "secondary" : undefined} busy={state.kind === "loading"} onClick={() => void load()}>
          {state.kind === "loading" ? t.loading : state.kind === "ready" ? t.refresh : t.prepare}
        </Button>
      )}
      {state.kind === "not-found" ? <p role="alert">{t.notFound}</p> : null}
      {state.kind === "not-defended" ? <p role="status">{t.notDefended}</p> : null}
      {state.kind === "unavailable" ? <p role="alert">{t.unavailable}</p> : null}
    </section>
  );
}
