"use client";

import { Button, Checkbox, Select } from "@ductura/ui";
import { useEffect, useState } from "react";

import { OglEmpty, OglIcon, oglStyles } from "../ogl-dialog/parts";
import styles from "./SubmissionComparisonDialogs.module.css";
import { ComparisonResult } from "./ComparisonResult";
import { readComparison, readSubmittedVersions, type Comparison, type ComparisonApi, type Read } from "./comparison-read";
import { comparisonHr as t } from "./messages.hr";

/** Why there is no comparison: with one sent version the student is told so (NF2-P14). */
export const emptyText = (versions: number): string => versions === 1 ? `${t.empty} ${t.oneVersion}` : t.empty;

export type VersionComparisonProps = { client: ComparisonApi; documentId: string; replayHref?: string };
/** "with": one menu "Usporedi s …" of the sent versions against the newest sent one (decision 2160). */
type Mode = "page" | "with" | "submissions" | "round";

function ReadFailure({ message, retry }: { message: string; retry: () => void }) {
  return <div><p role="alert">{message}</p><Button tone="quiet" onClick={retry}>{t.retry}</Button></div>;
}

function SelectedComparison({ client, documentId, from, to, onlyChanges, fromLabel, toLabel }: Pick<VersionComparisonProps, "client" | "documentId"> & {
  from: number; to: number; onlyChanges: boolean; fromLabel?: string; toLabel?: string;
}) {
  const [read, setRead] = useState<Read<Comparison>>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    void readComparison(client, documentId, from, to).then((result) => { if (current) setRead(result); });
    return () => { current = false; };
  }, [client, documentId, from, to, attempt]);

  if (!read) return <p role="status">{t.loadingComparison}</p>;
  if (read.kind !== "ready") return <ReadFailure message={read.kind === "not-found" ? t.notFound : t.compareError}
    retry={() => { setRead(undefined); setAttempt((n) => n + 1); }} />;
  return <ComparisonResult comparison={read.value} onlyChanges={onlyChanges} fromLabel={fromLabel} toLabel={toLabel} />;
}

type Versions = Extract<Awaited<ReturnType<typeof readSubmittedVersions>>, { kind: "ready" }>["value"];

function VersionPicker({ client, documentId, versions, mode }: Pick<VersionComparisonProps, "client" | "documentId"> & {
  versions: Versions; mode: Mode;
}) {
  const [newest, previous] = versions;
  const [from, setFrom] = useState(previous?.revision ?? 0);
  const [to, setTo] = useState(newest?.revision ?? 0);
  const [onlyChanges, setOnlyChanges] = useState(mode !== "page");
  const choices = mode === "with" ? versions.slice(1) : versions;
  const options = choices.map(({ revision, savedMinute }) => ({ value: String(revision), label: mode === "page" ? t.version(revision, savedMinute) : t.compactVersion(revision, savedMinute) }));
  const labelOf = (revision: number) => {
    const found = versions.find((version) => version.revision === revision);
    return found ? t.version(found.revision, found.savedMinute) : undefined;
  };
  return (
    <>
      {mode === "submissions" && <div className={styles.timeline} role="group" aria-label={t.timeline}>
        {options.map(({ value, label }) => <button type="button" key={value} title={label} aria-label={label} aria-pressed={Number(value) === from}
          onClick={() => setFrom(Number(value))}>V{value}</button>)}
      </div>}
      {mode === "with" && <Select label={t.compareWith} options={options} value={from} hint={t.draftHint}
        onChange={(event) => setFrom(Number(event.currentTarget.value))} />}
      {mode !== "round" && mode !== "with" && <div className={oglStyles.grid2}>
        <Select label={t.from} options={options} value={from} onChange={(event) => setFrom(Number(event.currentTarget.value))} />
        <Select label={t.to} options={options} value={to} onChange={(event) => setTo(Number(event.currentTarget.value))} />
      </div>}
      <Checkbox label={t.onlyChanges} checked={onlyChanges} onChange={(event) => setOnlyChanges(event.currentTarget.checked)} />
      {from === to ? <OglEmpty><p role="status">{t.samePoint}</p></OglEmpty> : <SelectedComparison key={`${from}:${to}`} client={client}
        documentId={documentId} from={from} to={to} onlyChanges={onlyChanges} fromLabel={labelOf(from)} toLabel={labelOf(to)} />}
    </>
  );
}

function VersionsRead({ client, documentId, replayHref, mode }: VersionComparisonProps & { mode: Mode }) {
  const [read, setRead] = useState<Read<Versions>>();
  const [attempt, setAttempt] = useState(0);
  const limit = mode === "page" || mode === "with" ? Infinity : 8;
  useEffect(() => {
    const controller = new AbortController();
    void readSubmittedVersions(client, documentId, controller.signal, limit).then((result) => {
      if (!controller.signal.aborted) setRead(result);
    });
    return () => controller.abort();
  }, [client, documentId, attempt, limit]);

  if (!read) return <p role="status">{t.loadingVersions}</p>;
  if (read.kind !== "ready") return <ReadFailure message={read.kind === "not-found" ? t.notFound : t.versionsError}
    retry={() => { setRead(undefined); setAttempt((n) => n + 1); }} />;
  if (read.value.length < 2) return <><OglEmpty><p role="status">{emptyText(read.value.length)}</p></OglEmpty>
    {replayHref && <p className={styles.replayRow}><a className={oglStyles.soft} href={replayHref}><OglIcon name="CirclePlay" />{t.replay}</a></p>}</>;
  return <VersionPicker key={mode} client={client} documentId={documentId} versions={read.value} mode={mode} />;
}

export function VersionComparison({ mode = "page", ...props }: VersionComparisonProps & { mode?: Mode }) {
  return <div className={styles.versions}><VersionsRead key={props.documentId} {...props} mode={mode} /></div>;
}
