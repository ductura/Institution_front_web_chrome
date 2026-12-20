"use client";

// NF-S-REPOZITORIJ-WEB: "Pripremi za repozitorij", shown to the student only after the defense. It reads the
// package through the contract, shows the metadata and the gaps, lets the student choose a licence or an
// embargo, and downloads the PDF and the metadata file. A read that fails is never "empty" (B-6).
import { useState } from "react";

import { goToSignIn } from "@/client/api";
import { Button, Select, TextField } from "@ductura/ui";

import { downloadBlob } from "../../../../../../src/components/editor/EarlierDraft";
import { pdfBytes, readRepositoryPackage, type RepositoryPackage, type RepositoryPackageRead } from "../../../../../../src/client/repository-package";
import { useRegion } from "../../settings/region/use-region";
import { checkChoice, gapsOf, LICENCES, metadataFile, type Access, type Licence } from "./repository-model";
import { repositoryHr as t } from "./repository-messages.hr";

type Read = (documentId: string) => Promise<RepositoryPackageRead>;
type Save = (blob: Blob, filename: string) => void;
const todayZagreb = (): string => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Zagreb" }).format(new Date());

function Metadata({ pkg }: { pkg: RepositoryPackage }) {
  const region = useRegion("hr");
  const m = pkg.metadata;
  const row = (label: string, value: string | null | undefined) => (
    <li key={label}><strong>{label}</strong>: {value === null || value === undefined || value === "" ? t.missing : value}</li>
  );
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
        {row(t.fields.type, m.type)}
        {row(t.fields.publisher, m.publisher)}
        {row(t.fields.language, m.language)}
        {row(t.fields.subject, m.subject.join(", "))}
        {row(t.fields.description, m.description)}
      </ul>
    </section>
  );
}

export function RepositoryPackageView({ pkg, save = downloadBlob, today = todayZagreb }: { pkg: RepositoryPackage; save?: Save; today?: () => string }) {
  const [access, setAccess] = useState<Access>("open");
  const [licence, setLicence] = useState<Licence>("cc-by");
  const [until, setUntil] = useState("");
  const [problem, setProblem] = useState<keyof typeof t.problems | null>(null);
  const [note, setNote] = useState<{ tone: "status" | "alert"; text: string } | null>(null);

  // A gap about the licence is closed by the student's choice; the server cannot know it.
  const gaps = gapsOf(pkg).filter((g) => g !== "licence" && g in t.gaps);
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
    <div data-testid="repository-package">
      <Metadata pkg={pkg} />
      {gaps.length > 0 ? <ul aria-label="gaps">{gaps.map((g) => <li key={g}>{t.gaps[g as keyof typeof t.gaps]}</li>)}</ul> : null}
      <form onSubmit={(e) => e.preventDefault()}>
        <Select label={t.accessLabel} name="access" value={access} onChange={(e) => { setAccess(e.target.value as Access); setProblem(null); }}
          options={(["open", "embargo"] as const).map((a) => ({ value: a, label: t.access[a] }))} />
        {access === "open" ? (
          <Select label={t.licenceLabel} name="licence" value={licence} onChange={(e) => setLicence(e.target.value as Licence)}
            options={LICENCES.map((l) => ({ value: l, label: t.licences[l] }))} />
        ) : (
          <TextField label={t.embargoLabel} hint={t.embargoHint} type="date" name="embargoUntil" value={until}
            onChange={(e) => { setUntil(e.target.value); setProblem(null); }} error={problem === null ? undefined : t.problems[problem]} />
        )}
        <Button type="button" onClick={downloadPdf}>{t.downloadPdf}</Button>
        <Button type="button" onClick={downloadMetadata}>{t.downloadMetadata}</Button>
      </form>
      {note !== null ? <p role={note.tone === "alert" ? "alert" : "status"}>{note.text}</p> : null}
      <section aria-label={t.howTitle}>
        <h4>{t.howTitle}</h4>
        <ol>{t.how.map((step) => <li key={step}>{step}</li>)}</ol>
      </section>
    </div>
  );
}

/** The student's block under the stage: only after the defense, and only a button until the package is asked for. */
export function RepositorySection({ documentId, read = readRepositoryPackage as Read, save, today }: { documentId: string; read?: Read; save?: Save; today?: () => string }) {
  const [state, setState] = useState<{ kind: "idle" | "loading" } | RepositoryPackageRead>({ kind: "idle" });
  const load = async () => {
    setState({ kind: "loading" });
    const r = await read(documentId);
    if (r.kind === "signed-out") { goToSignIn(window.location.pathname); return; }
    setState(r);
  };
  return (
    <section aria-label={t.title} data-testid="repository-section">
      <h3>{t.title}</h3>
      <p>{t.intro}</p>
      {state.kind === "ready" ? <RepositoryPackageView pkg={state.value} save={save} today={today} /> : (
        <Button type="button" busy={state.kind === "loading"} onClick={() => void load()}>{state.kind === "loading" ? t.loading : t.prepare}</Button>
      )}
      {state.kind === "not-found" ? <p role="alert">{t.notFound}</p> : null}
      {state.kind === "not-defended" ? <p role="status">{t.notDefended}</p> : null}
      {state.kind === "unavailable" ? <p role="alert">{t.unavailable}</p> : null}
    </section>
  );
}
