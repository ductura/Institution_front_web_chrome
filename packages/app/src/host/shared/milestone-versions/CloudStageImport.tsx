"use client";

// PROC-DRIVE-WEB (PROC-DRIVE-SRV, Ustav C-14, C-45): "Uvezi povijest verzija iz OneDrivea / Google Drivea" for one stage.
// Three steps in one dialog: (1) what is read and what is not, before any sign-in with the provider; (2) the student names
// one document and ticks versions the provider listed; (3) a preview of every ticked version, kept only on "Potvrdi".
// The text names no count, score or mark (C-6, C-7, C-8). Deleting already confirmed versions has no route yet: said so.
import { useEffect, useRef, useState } from "react";
import { Button, Checkbox, Dialog, TextField } from "@ductura/ui";

import {
  CLOUD_PROVIDERS, cloudProviders, cloudVersions, connectCloud, disconnectCloud,
  type CloudProvider, type CloudProviderState, type CloudVersion,
} from "../../../../../../src/client/cloud-import";
import { useLocale } from "../../../i18n";
import { CLOUD_MAX_VERSIONS, previewCloudStage, type CloudStagePreview } from "./cloud-port";
import { confirmVersion, type Call } from "./port";
import { minuteText } from "./StageVersions";
import type { StageVersionsText } from "./messages.hr";

type Notice = keyof StageVersionsText["cloud"]["notices"];
type Step = "consent" | "pick" | "review";

export function CloudStageImport({ documentId, milestoneId, stage, call, onSessionEnd, onConfirmed }: {
  documentId: string; milestoneId: string; stage: string; call: Call; onSessionEnd: () => void; onConfirmed: () => void;
}) {
  const t = useLocale().app.stageVersions.cloud;
  const [open, setOpen] = useState(false);
  const [providers, setProviders] = useState<CloudProviderState[] | null>(null);
  const [provider, setProvider] = useState<CloudProvider | null>(null);
  const [step, setStep] = useState<Step>("consent");
  const [consentUrl, setConsentUrl] = useState<string | null>(null);
  const [fileRef, setFileRef] = useState("");
  const [versions, setVersions] = useState<CloudVersion[] | null>(null);
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const [previews, setPreviews] = useState<readonly CloudStagePreview[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  /** Id of the latest request; an answer to an older one is ignored. */
  const latest = useRef(0);

  const end = (kind: string) => {
    if (kind === "signedOut") { onSessionEnd(); return true; }
    return false;
  };
  const fail = (kind: Notice) => { if (!end(kind)) setNotice(kind); };

  useEffect(() => {
    if (!open) return;
    const mine = ++latest.current;
    setProviders(null);
    void cloudProviders(call).then((result) => {
      if (mine !== latest.current) return;
      if (result.kind === "providers") setProviders(result.providers);
      else { setProviders([]); fail(result.kind === "invalid" ? "unavailable" : result.kind); }
    });
    return () => { latest.current += 1; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, call]);

  const reset = () => {
    latest.current += 1;
    setOpen(false); setStep("consent"); setProvider(null); setConsentUrl(null); setFileRef(""); setVersions(null);
    setChosen([]); setPreviews([]); setBusy(false); setNotice(null);
  };
  const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
  const state = provider ? providers?.find((p) => p.provider === provider) : undefined;
  const pick = (next: CloudProvider) => {
    latest.current += 1;
    setProvider(next); setConsentUrl(null); setVersions(null); setChosen([]); setNotice(null); setBusy(false);
    setStep(providers?.find((p) => p.provider === next)?.connected ? "pick" : "consent");
  };

  const connect = async () => {
    if (!provider || busy) return;
    if (offline()) return setNotice("offline");
    const mine = ++latest.current;
    setBusy(true);
    const result = await connectCloud(documentId, provider, window.location.pathname, call);
    if (mine !== latest.current) return;
    setBusy(false);
    if (result.kind === "consent") { setConsentUrl(result.authorizationUrl); setNotice(null); } else fail(result.kind);
  };
  const revoke = async () => {
    if (!provider || busy) return;
    const mine = ++latest.current;
    setBusy(true);
    const result = await disconnectCloud(provider, call);
    if (mine !== latest.current) return;
    setBusy(false);
    if (result.kind !== "disconnected") return fail(result.kind);
    setProviders((all) => all && all.map((p) => (p.provider === provider ? { ...p, connected: false } : p)));
    setVersions(null); setChosen([]); setConsentUrl(null); setStep("consent");
    setNotice(null);
    setRevoked(true);
  };
  const [revoked, setRevoked] = useState(false);
  const list = async () => {
    if (!provider || busy) return;
    if (fileRef.trim() === "") return setNotice("noFileRef");
    if (offline()) return setNotice("offline");
    const mine = ++latest.current;
    setBusy(true); setNotice(null); setChosen([]);
    const result = await cloudVersions(documentId, provider, fileRef.trim(), call);
    if (mine !== latest.current) return;
    setBusy(false);
    if (result.kind === "versions") setVersions(result.versions); else { setVersions(null); fail(result.kind); }
  };
  const toggle = (id: string, on: boolean) => {
    setNotice(null);
    setChosen((now) => (on ? (now.includes(id) ? now : [...now, id]) : now.filter((x) => x !== id)));
  };
  const review = async () => {
    if (!provider || busy) return;
    if (chosen.length === 0) return setNotice("noneChosen");
    if (chosen.length > CLOUD_MAX_VERSIONS) return setNotice("tooMany");
    if (offline()) return setNotice("offline");
    const mine = ++latest.current;
    setBusy(true); setNotice(null);
    const result = await previewCloudStage(call, documentId, provider, milestoneId, fileRef.trim(), chosen);
    if (mine !== latest.current) return;
    setBusy(false);
    if (result.kind === "previews") { setPreviews(result.previews); setStep("review"); }
    else fail(result.kind === "empty" ? "empty" : result.kind);
  };
  const confirm = async () => {
    if (busy || previews.length === 0) return;
    const mine = ++latest.current;
    setBusy(true); setNotice(null);
    let failed: CloudStagePreview[] = [];
    let expired = false;
    for (const preview of previews) {
      const result = await confirmVersion(call, documentId, preview);
      if (mine !== latest.current) return;
      if (result.kind === "signedOut") { setBusy(false); onSessionEnd(); return; }
      if (result.kind !== "done") { failed = [...failed, preview]; expired ||= result.kind === "expired"; }
    }
    setBusy(false);
    onConfirmed();
    if (failed.length === 0) { reset(); setDone(true); return; }
    setPreviews(failed);
    setNotice(expired ? "expired" : failed.length === previews.length ? "unavailable" : "partial");
  };
  const [done, setDone] = useState(false);

  const providerName = (p: CloudProvider) => t.provider[p];

  return (
    <>
      <Button tone="quiet" aria-label={t.openFor(stage)} onClick={() => { setDone(false); setRevoked(false); setOpen(true); }}>{t.open}</Button>
      {done ? <p role="status">{t.notices.done}</p> : null}
      {open ? (
        <Dialog open wide title={t.title} onClose={() => { if (!busy) reset(); }} actions={(
          <>
            {step === "review" ? <Button tone="quiet" disabled={busy} onClick={() => { setStep("pick"); setNotice(null); }}>{t.back}</Button> : null}
            {step === "review"
              ? <Button busy={busy} disabled={busy || previews.length === 0} onClick={() => void confirm()}>{busy ? t.confirmingAll : t.confirmAll}</Button>
              : null}
            <Button tone="quiet" disabled={busy} onClick={reset}>{t.close}</Button>
          </>
        )}>
          {step !== "review" ? (
            <>
              <h3>{t.consentTitle}</h3>
              <p>{t.consentLead}</p>
              <h4>{t.readsTitle}</h4>
              <ul>{t.reads.map((line) => <li key={line}>{line}</li>)}</ul>
              <h4>{t.notReadsTitle}</h4>
              <ul>{t.notReads.map((line) => <li key={line}>{line}</li>)}</ul>
              <div role="group" aria-label={t.providers}>
                {CLOUD_PROVIDERS.map((name) => {
                  const known = providers?.find((p) => p.provider === name);
                  return (
                    <Button key={name} tone="quiet" aria-pressed={provider === name} disabled={providers === null || !known || (!known.enabled && !known.connected) || busy} onClick={() => pick(name)}>
                      {providerName(name)}{known && !known.enabled ? ` (${t.off})` : known?.connected ? ` (${t.connected})` : ""}
                    </Button>
                  );
                })}
              </div>
            </>
          ) : null}
          {step === "consent" && provider && state?.enabled && !state.connected ? (
            consentUrl
              ? <p><a href={consentUrl} rel="noreferrer">{t.connectNext}</a></p>
              : <Button busy={busy} disabled={busy} onClick={() => void connect()}>{t.connect}</Button>
          ) : null}
          {step === "pick" && provider && state?.connected ? (
            <>
              {state.enabled ? (
                <>
                  <TextField label={t.fileRef} hint={t.fileRefHint} value={fileRef} disabled={busy}
                    onChange={(event) => { latest.current += 1; setBusy(false); setNotice(null); setFileRef(event.target.value); setVersions(null); setChosen([]); }} />
                  <Button busy={busy} disabled={busy} onClick={() => void list()}>{busy && versions === null ? t.listing : t.list}</Button>
                </>
              ) : null}
              <Button tone="quiet" disabled={busy} onClick={() => void revoke()}>{t.revoke}</Button>
              {state.enabled && versions ? (
                <div role="group" aria-label={t.versions}>
                  <p>{versions.length === 0 ? t.none : t.pickHint}</p>
                  {versions.map((v) => (
                    <Checkbox key={v.versionId} label={t.version(minuteText(v.savedAt))} checked={chosen.includes(v.versionId)} disabled={busy}
                      onChange={(event) => toggle(v.versionId, event.target.checked)} />
                  ))}
                  {versions.length > 0 ? <Button busy={busy} disabled={busy} onClick={() => void review()}>{busy ? t.reviewing : t.review}</Button> : null}
                </div>
              ) : null}
              <Button tone="quiet" disabled aria-describedby="drive-delete-note">{t.deleteImported}</Button>
              <p id="drive-delete-note">{t.deleteUnavailable}</p>
            </>
          ) : null}
          {step === "review" ? (
            <>
              <h3>{t.reviewTitle}</h3>
              <p>{t.reviewLead}</p>
              <div data-testid="cloud-stage-previews">
                {previews.map((preview) => (
                  <section key={preview.versionId} aria-label={t.previewOf(providerName(preview.provider), minuteText(preview.providerSavedAt))}>
                    <h4>{t.previewOf(providerName(preview.provider), minuteText(preview.providerSavedAt))}</h4>
                    {preview.blocks.map((block, index) => block.heading
                      ? <p key={index}><strong>{block.text}</strong></p>
                      : <p key={index} style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{block.text}</p>)}
                  </section>
                ))}
              </div>
            </>
          ) : null}
          {revoked && step === "consent" && notice === null ? <p role="status">{t.revoked}</p> : null}
          {notice !== null ? <p role="alert">{t.notices[notice]}</p> : null}
        </Dialog>
      ) : null}
    </>
  );
}
