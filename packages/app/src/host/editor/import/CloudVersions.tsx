"use client";

// F4-PM2-R21 (M8.11): the section "Verzija iz oblaka" of the import dialog. Providers and the
// consent page come from the server; the student names the file, picks a listed version, and the
// preview goes up to ImportHost, whose "Potvrdi uvoz" (confirmImport) is the only way the text enters.
import { useEffect, useRef, useState } from "react";
import { Button } from "@ductura/ui";

import {
  CLOUD_PROVIDERS, cloudProviders, cloudVersions, connectCloud, disconnectCloud, previewCloudVersion,
  type CloudProvider, type CloudProviderState, type CloudVersion,
} from "../../../../../../src/client/cloud-import.ts";
import type { ImportPreview } from "../../../../../../src/client/import.ts";

import { cloudImportHr as t } from "./cloud-messages.hr";
import styles from "./Import.module.css";

type Api = NonNullable<Parameters<typeof cloudProviders>[0]>;
type Props = { documentId: string; call?: Api; onPreview: (preview: ImportPreview) => void };
type Failure = Exclude<Awaited<ReturnType<typeof cloudVersions>>, { kind: "versions" }>["kind"] | "empty";

export function CloudVersions({ documentId, call, onPreview }: Props) {
  const [providers, setProviders] = useState<CloudProviderState[] | null>(null);
  const [provider, setProvider] = useState<CloudProvider | null>(null);
  const [fileRef, setFileRef] = useState("");
  const [versions, setVersions] = useState<CloudVersion[] | null>(null);
  const [consent, setConsent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  /** Id of the latest request; an answer to an older one is ignored. */
  const latest = useRef(0);

  useEffect(() => {
    const mine = ++latest.current;
    void cloudProviders(call).then((result) => {
      if (mine !== latest.current) return;
      if (result.kind === "providers") setProviders(result.providers);
      else setMessage(t[result.kind]);
    });
    return () => { latest.current += 1; };
  }, [call]);

  const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
  const fail = (kind: Failure) => setMessage(t[kind]);
  const state = provider ? providers?.find((p) => p.provider === provider) : undefined;

  const pick = (next: CloudProvider) => { latest.current += 1; setProvider(next); setVersions(null); setConsent(null); setMessage(""); setBusy(false); };
  const connect = async () => {
    if (!provider) return;
    if (offline()) return setMessage(t.offline);
    const mine = ++latest.current;
    setBusy(true);
    const result = await connectCloud(documentId, provider, window.location.pathname, call);
    if (mine !== latest.current) return;
    setBusy(false);
    if (result.kind === "consent") { setConsent(result.authorizationUrl); setMessage(""); } else fail(result.kind);
  };
  const disconnect = async () => {
    if (!provider) return;
    const mine = ++latest.current;
    setBusy(true);
    const result = await disconnectCloud(provider, call);
    if (mine !== latest.current) return;
    setBusy(false);
    if (result.kind !== "disconnected") return fail(result.kind);
    setProviders((all) => all && all.map((p) => (p.provider === provider ? { ...p, connected: false } : p)));
    setVersions(null);
    setMessage(t.disconnected);
  };
  const list = async () => {
    if (!provider) return;
    if (fileRef.trim() === "") return setMessage(t.noFileRef);
    if (offline()) return setMessage(t.offline);
    const mine = ++latest.current;
    setBusy(true);
    setMessage("");
    const result = await cloudVersions(documentId, provider, fileRef.trim(), call);
    if (mine !== latest.current) return;
    setBusy(false);
    if (result.kind === "versions") setVersions(result.versions); else { setVersions(null); fail(result.kind); }
  };
  const preview = async (versionId: string) => {
    if (!provider) return;
    if (offline()) return setMessage(t.offline);
    const mine = ++latest.current;
    setBusy(true);
    setMessage("");
    const result = await previewCloudVersion(documentId, provider, fileRef.trim(), versionId, call);
    if (mine !== latest.current) return;
    setBusy(false);
    if (result.kind === "preview") onPreview(result.preview); else fail(result.kind);
  };

  if (providers === null && message === "") return <p role="status">{t.loading}</p>;
  return (
    <section className={styles.stack} aria-labelledby="uvoz-oblak" data-cloud-import="">
      <h3 id="uvoz-oblak">{t.heading}</h3>
      <p>{t.note}</p>
      <div className={styles.row} role="group" aria-label={t.providers}>
        {CLOUD_PROVIDERS.map((name) => {
          const known = providers?.find((p) => p.provider === name);
          return (
            <Button key={name} tone="quiet" aria-pressed={provider === name} disabled={!known || (!known.enabled && !known.connected) || busy} onClick={() => pick(name)}>
              {t.provider[name]}{known && !known.enabled ? ` (${t.off})` : known?.connected ? ` (${t.connected})` : ""}
            </Button>
          );
        })}
      </div>
      {provider && state && state.enabled && !state.connected && (consent
        ? <p><a href={consent} rel="noreferrer">{t.connectNext}</a></p>
        : <Button disabled={busy} onClick={() => void connect()}>{t.connect}</Button>)}
      {provider && state?.connected && <>
        {state.enabled && <>
        <label htmlFor="uvoz-oblak-datoteka">{t.fileRef}</label>
        <input id="uvoz-oblak-datoteka" value={fileRef} disabled={busy} onChange={(event) => { latest.current += 1; setBusy(false); setMessage(""); setFileRef(event.target.value); setVersions(null); }} aria-describedby="uvoz-oblak-pomoc" />
        <p id="uvoz-oblak-pomoc">{t.fileRefHint}</p>
        <Button disabled={busy} onClick={() => void list()}>{t.list}</Button>
        </>}
        <Button tone="quiet" disabled={busy} onClick={() => void disconnect()}>{t.disconnect}</Button>
        {state.enabled && versions && (
          <div role="group" aria-label={t.versions}>
            <p>{versions.length === 0 ? t.none : t.partial}</p>
            <ul>
              {versions.map((version) => (
                <li key={version.versionId}>
                  <span>{t.version(version.savedAt, version.byteLength)}</span>{" "}
                  <Button tone="quiet" disabled={busy} onClick={() => void preview(version.versionId)}>{t.preview}</Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </>}
      <p role="status" data-cloud-message="">{message}</p>
    </section>
  );
}
