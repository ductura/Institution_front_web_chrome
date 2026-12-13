"use client";

// PROC-KT-WEB: the versions of each stage that the student brings in from a .docx or .odt file. `WorkVersions` reads the
// list of one work once; `StageVersions` shows one stage's part of it. The student uploads (a preview first, then
// "Potvrdi verziju"), sends a version for review and compares two versions; the teacher sees what the server lists for
// them (the versions sent for review) and compares the same way. The view is the same for both (C-4): each version says
// "Uvezeno iz datoteke" (C-45), its format and its minutes, nothing else (C-6, C-7, C-8). A comparison is read only on a click.
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Checkbox, Dialog, DiffView, Select, type DiffPart } from "@ductura/ui";

import { createApi } from "@/client/api";
import { unchangedParagraphs } from "../../../../../../src/components/editor/diff/messages.hr.ts";
import { zagrebWall } from "@/lib/i18n/zagreb";
import { useLocale } from "../../../i18n";
import {
  compareVersions, confirmVersion, readVersions, shareVersion, uploadVersion, versionsOf,
  type Call, type StageVersion, type VersionComparison, type VersionPreview, type VersionsRead,
} from "./port";
import { CloudStageImport } from "./CloudStageImport";
import { readCloudSource, type CloudSource } from "./cloud-port";
import type { StageVersionsText } from "./messages.hr";
import { FileFactsSection } from "./FileFacts";

type Notice = keyof StageVersionsText["notices"];
type Shared = {
  readonly documentId: string;
  readonly call: Call;
  readonly student: boolean;
  readonly read: VersionsRead | null;
  readonly reload: () => void;
  readonly sessionEnded: () => void;
};

const Versions = createContext<Shared | null>(null);

/** File format names are the same in every language. */
const FORMAT = { docx: "DOCX", odt: "ODT" } as const;
const pad = (n: number) => String(n).padStart(2, "0");
/** Zagreb wall clock, to the minute, the same in both languages. */
export function minuteText(iso: string): string {
  const epoch = Date.parse(iso);
  if (Number.isNaN(epoch)) return iso;
  const w = zagrebWall(epoch);
  return `${w.day}. ${w.month}. ${w.year}. ${pad(w.hour)}:${pad(w.minute)}`;
}

/**
 * The comparison's blocks as one text with additions and removals marked; no counts of changes.
 * With `onlyChanged` each run of unchanged blocks is replaced by one "N nepromijenjenih odlomaka" line;
 * removed and added blocks stay as they are, so a deletion and a replacement are still told apart.
 */
export function comparisonParts(comparison: VersionComparison, onlyChanged = false): DiffPart[] {
  if (!onlyChanged) {
    return comparison.blocks.map((block, index) => ({
      kind: block.change === "unchanged" ? "same" : block.change,
      text: (index === 0 ? "" : "\n\n") + block.text,
    }));
  }
  const parts: DiffPart[] = [];
  const add = (kind: DiffPart["kind"], text: string) => parts.push({ kind, text: (parts.length === 0 ? "" : "\n\n") + text });
  let hidden = 0;
  const flush = () => { if (hidden > 0) add("same", unchangedParagraphs(hidden)); hidden = 0; };
  for (const block of comparison.blocks) {
    if (block.change === "unchanged") { hidden += 1; continue; }
    flush();
    add(block.change, block.text);
  }
  flush();
  return parts;
}

/** `student` shows the upload and send buttons; the teacher's view leaves them out. */
export function WorkVersions({ documentId, call: given, student, onSessionEnd, children }: {
  documentId: string; call?: Call; student: boolean; onSessionEnd?: () => void; children: ReactNode;
}) {
  // One client for the life of the section: a new one each render would read the list again and again.
  const [call] = useState(() => given ?? createApi());
  const [read, setRead] = useState<VersionsRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setRead(null);
    void readVersions(call, documentId).then((next) => { if (active) setRead(next); });
    return () => { active = false; };
  }, [call, documentId, attempt]);
  useEffect(() => { if (read?.kind === "signedOut") onSessionEnd?.(); }, [read, onSessionEnd]);
  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  const sessionEnded = useCallback(() => setRead({ kind: "signedOut" }), []);
  return <Versions.Provider value={{ documentId, call, student, read, reload, sessionEnded }}>{children}</Versions.Provider>;
}

function Upload({ shared, milestoneId, stage, onNotice }: {
  shared: Shared; milestoneId: string; stage: string; onNotice: (notice: Notice) => void;
}) {
  const t = useLocale().app.stageVersions;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<VersionPreview | null>(null);
  const [confirming, setConfirming] = useState(false);

  const picked = async () => {
    const file = input.current?.files?.[0];
    if (input.current) input.current.value = "";
    if (!file || busy) return;
    setBusy(true);
    const result = await uploadVersion(shared.call, shared.documentId, milestoneId, file);
    setBusy(false);
    if (result.kind === "preview") { setPreview(result.preview); return; }
    if (result.kind === "signedOut") { shared.sessionEnded(); return; }
    onNotice(result.kind);
  };
  const confirm = async () => {
    if (preview === null || confirming) return;
    setConfirming(true);
    const result = await confirmVersion(shared.call, shared.documentId, preview);
    setConfirming(false);
    setPreview(null);
    if (result.kind === "signedOut") { shared.sessionEnded(); return; }
    onNotice(result.kind === "done" ? "confirmed" : result.kind);
    shared.reload();
  };

  return (
    <>
      <input ref={input} type="file" accept=".docx,.odt" hidden tabIndex={-1} aria-hidden="true" onChange={() => void picked()} />
      <Button tone="quiet" busy={busy} aria-label={busy ? undefined : t.uploadFor(stage)} onClick={() => input.current?.click()}>
        {busy ? t.uploading : t.upload}
      </Button>
      {preview !== null ? (
        <Dialog open wide title={t.previewTitle} onClose={() => { if (!confirming) setPreview(null); }} actions={(
          <>
            <Button tone="quiet" disabled={confirming} onClick={() => setPreview(null)}>{t.cancel}</Button>
            <Button busy={confirming} disabled={confirming} onClick={() => void confirm()}>{confirming ? t.confirming : t.confirm}</Button>
          </>
        )}>
          <p>{t.previewLead}</p>
          <p><strong>{t.imported}</strong>, {FORMAT[preview.fileFormat]}</p>
          <div data-testid="stage-version-preview">
            {preview.blocks.map((block, index) => block.heading
              ? <p key={index}><strong>{block.text}</strong></p>
              : <p key={index} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{block.text}</p>)}
          </div>
        </Dialog>
      ) : null}
    </>
  );
}

function Compare({ shared, versions, Heading }: { shared: Shared; versions: readonly StageVersion[]; Heading: HeadingTag }) {
  const t = useLocale().app.stageVersions;
  const [from, setFrom] = useState(versions[1]?.versionId ?? "");
  const [to, setTo] = useState(versions[0]?.versionId ?? "");
  const [busy, setBusy] = useState(false);
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [result, setResult] = useState<{ kind: "ready"; comparison: VersionComparison } | { kind: "message"; text: string } | null>(null);
  const options = versions.map((v) => ({ value: v.versionId, label: t.versionOption(FORMAT[v.fileFormat], minuteText(v.confirmedMinute)) }));

  const run = async () => {
    if (busy) return;
    if (from === to) { setResult({ kind: "message", text: t.compareSame }); return; }
    setBusy(true);
    const read = await compareVersions(shared.call, shared.documentId, from, to);
    setBusy(false);
    if (read.kind === "ready") setResult(read);
    else if (read.kind === "signedOut") shared.sessionEnded();
    else setResult({ kind: "message", text: t.notices.unavailable });
  };

  return (
    <div>
      <Heading>{t.compareTitle}</Heading>
      <Select label={t.compareFrom} options={options} value={from} onChange={(e) => { setFrom(e.target.value); setResult(null); }} />
      <Select label={t.compareTo} options={options} value={to} onChange={(e) => { setTo(e.target.value); setResult(null); }} />
      <Button tone="quiet" busy={busy} onClick={() => void run()}>{busy ? t.comparing : t.compare}</Button>
      {result?.kind === "message" ? <p role="status">{result.text}</p> : null}
      {result?.kind === "ready" ? (
        <>
          <Checkbox label={t.onlyChanged} checked={onlyChanged} onChange={(e) => setOnlyChanged(e.currentTarget.checked)} />
          <DiffView parts={comparisonParts(result.comparison, onlyChanged)} />
        </>
      ) : null}
    </div>
  );
}

/** Where each kept version came from (C-45): a provider's name and time, or nothing for a version from a file. */
function useSources(shared: Shared | null, versions: readonly StageVersion[]) {
  const [sources, setSources] = useState<Readonly<Record<string, CloudSource | "file" | "unknown">>>({});
  const key = versions.map((v) => v.versionId).join();
  useEffect(() => {
    if (shared === null) return;
    let active = true;
    for (const v of versions) {
      void readCloudSource(shared.call, shared.documentId, v.versionId).then((source) => {
        if (active) setSources((now) => ({ ...now, [v.versionId]: source }));
      });
    }
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, shared?.call, shared?.documentId]);
  return sources;
}

/** The origin of a kept version; while it is not known (loading or failed) no origin is claimed. */
function SourceLine({ source, format }: { source: CloudSource | "file" | "unknown" | undefined; format: string }) {
  const t = useLocale().app.stageVersions;
  if (source === undefined || source === "unknown") return <p>{source === undefined ? t.cloud.sourceLoading : t.cloud.sourceUnknown}</p>;
  if (source === "file") return <p><strong>{t.imported}</strong>, {format}</p>;
  return <p><strong>{t.cloud.sourceLabel(t.cloud.provider[source.provider], minuteText(source.providerSavedAt))}</strong></p>;
}

/** One stage's versions; renders nothing outside a `WorkVersions`. */
/** The heading tag one level below the stage's own heading, so the outline does not skip a level (WCAG 1.3.1). */
type HeadingTag = "h4" | "h5";

export function StageVersions({ milestoneId, stage, level = 5 }: { milestoneId: string; stage: string; level?: 4 | 5 }) {
  const Heading: HeadingTag = level === 4 ? "h4" : "h5";
  const shared = useContext(Versions);
  const t = useLocale().app.stageVersions;
  const [notice, setNotice] = useState<Notice | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);
  const versions = shared !== null && shared.read?.kind === "ready" ? versionsOf(shared.read.versions, milestoneId) : [];
  const sources = useSources(shared, versions);
  if (shared === null) return null;
  const { read, student } = shared;

  const share = async (version: StageVersion) => {
    if (sharing !== null) return;
    setSharing(version.versionId);
    const result = await shareVersion(shared.call, shared.documentId, version);
    setSharing(null);
    if (result.kind === "signedOut") { shared.sessionEnded(); return; }
    setNotice(result.kind === "done" ? "shared" : result.kind);
    shared.reload();
  };

  return (
    <section aria-label={`${t.title}: ${stage}`} data-testid={`stage-versions-${milestoneId}`}>
      <Heading>{t.title}</Heading>
      {read === null ? <p>{t.loading}</p> : null}
      {read?.kind === "signedOut" ? <p role="alert">{t.signedOut}</p> : null}
      {read?.kind === "unavailable" ? (
        <>
          <p role="alert">{t.unavailable}</p>
          <Button tone="quiet" onClick={shared.reload}>{t.retry}</Button>
        </>
      ) : null}
      {read?.kind === "ready" && versions.length === 0 ? <p>{student ? t.none : t.noneShared}</p> : null}
      {versions.length > 0 ? (
        <ul>
          {versions.map((version) => (
            <li key={version.versionId}>
              <SourceLine source={sources[version.versionId]} format={FORMAT[version.fileFormat]} />
              <p>{t.confirmedAt(minuteText(version.confirmedMinute))}</p>
              <p>{version.sharedMinute !== null ? t.sharedAt(minuteText(version.sharedMinute)) : t.notShared}</p>
              <FileFactsSection call={shared.call} documentId={shared.documentId} versionId={version.versionId} onSessionEnd={shared.sessionEnded} />
              {student && version.sharedMinute === null ? (
                <>
                  <p>{t.shareNote}</p>
                  <Button tone="quiet" busy={sharing === version.versionId} disabled={sharing !== null}
                    aria-label={sharing === version.versionId ? undefined : t.shareFor(stage, minuteText(version.confirmedMinute))} onClick={() => void share(version)}>
                    {sharing === version.versionId ? t.sharing : t.share}
                  </Button>
                </>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {student && read?.kind === "ready" ? <Upload shared={shared} milestoneId={milestoneId} stage={stage} onNotice={setNotice} /> : null}
      {student && read?.kind !== "signedOut" && read?.kind !== "unavailable" ? (
        <CloudStageImport documentId={shared.documentId} milestoneId={milestoneId} stage={stage} call={shared.call}
          onSessionEnd={shared.sessionEnded} onConfirmed={shared.reload} />
      ) : null}
      {notice !== null ? <p role={notice === "confirmed" || notice === "shared" ? "status" : "alert"}>{t.notices[notice]}</p> : null}
      {versions.length > 1 ? <Compare key={versions.map((v) => v.versionId).join()} shared={shared} versions={versions} Heading={Heading} /> : null}
    </section>
  );
}
