"use client";

// WEB-GDOCS: "Uvezi iz Google Docsa" and "Izvezi u Google Docs". Nothing is drawn until gdocs.status.get says the
// feature is on, and it stays hidden when that answer fails. An import goes through the cloud-import routes with
// the provider "google" and enters the work only after "Potvrdi uvoz" (confirmImport), as a file does; an export
// sends the last saved revision to the student's Drive and never changes the work.
import { useEffect, useRef, useState } from "react";
import { Button, Dialog } from "@ductura/ui";

import { cloudVersions, previewCloudVersion, isFileRef, type CloudVersion } from "../../../../../../src/client/cloud-import.ts";
import { confirmImport, type ImportPreview } from "../../../../../../src/client/import.ts";
import { useLocalEditor, useLocalSignedOut } from "../../../../../../src/components/editor/LocalDocument.tsx";

import { announceImportConfirmed } from "../../shared/document-history/import-confirmed-event";
import { editorContent } from "../import/import-model";
import { useImportPoint } from "../import/import-point";
import { importPointHr } from "../import/import-point.messages.hr";
import { insertImported } from "../import/insert-imported";
import { connectGdocs, exportToGdocs, readGdocsStatus, type GdocsFailure, type GdocsStatus } from "./client";
import { WorkRow } from "../work/review/WorkRow";
import { gdocsHr as t } from "./messages.hr";

type Api = NonNullable<Parameters<typeof readGdocsStatus>[0]>;
type Props = { documentId: string; call?: Api; here?: string };
type Open = null | "import" | "export";
type Exported = { readonly documentUrl: string; readonly revision: number };

const offline = () => typeof navigator !== "undefined" && navigator.onLine === false;
const failureText = (kind: GdocsFailure["kind"] | "empty" | "expired" | "changed" | "notAllowed"): string => {
  switch (kind) {
    case "signedOut": return t.signedOut;
    case "disabled": return t.disabled;
    case "notConnected": return t.notConnected;
    case "forbidden": return t.export.forbidden;
    case "notFound": return t.import.notFound;
    case "tooLarge": return t.export.tooLarge;
    case "invalid": return t.import.invalid;
    case "notAllowed": return t.import.notAllowed;
    case "empty": return t.import.empty;
    case "expired": return t.import.expired;
    case "changed": return t.import.changed;
    default: return t.unavailable;
  }
};

export function GdocsHost({ documentId, call, here }: Props) {
  const editor = useLocalEditor();
  const signedOut = useLocalSignedOut();
  const point = useImportPoint(documentId, call);
  const [status, setStatus] = useState<GdocsStatus | null>(null);
  const [open, setOpen] = useState<Open>(null);
  const [consent, setConsent] = useState<string | null>(null);
  const [fileRef, setFileRef] = useState("");
  const [versions, setVersions] = useState<CloudVersion[] | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [exported, setExported] = useState<Exported | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState("");
  /** Id of the latest request; an answer to an older one is ignored. */
  const latest = useRef(0);

  useEffect(() => {
    if (documentId === "") return undefined;
    const mine = ++latest.current;
    void readGdocsStatus(call).then((result) => { if (mine === latest.current) setStatus(result); });
    return () => { latest.current += 1; };
  }, [call, documentId]);

  // The editor session ended (signed out, here or in another tab): drop every preview, answer and pending request,
  // so no imported text stays on screen of a shared browser.
  useEffect(() => {
    if (!signedOut) return;
    latest.current += 1;
    setOpen(null); setConsent(null); setFileRef(""); setVersions(null); setPreview(null); setExported(null); setBusy(false); setMessage(""); setDone("");
  }, [signedOut]);

  if (signedOut || documentId === "" || status === null || status.kind !== "status" || !status.enabled) return null;

  const writable = !!editor && !editor.isDestroyed && editor.isEditable;
  const connected = status.connected;
  const reset = () => { setConsent(null); setFileRef(""); setVersions(null); setPreview(null); setExported(null); setBusy(false); setMessage(""); };
  const show = (next: Open) => () => { latest.current += 1; reset(); setDone(""); setOpen(next); };
  const close = () => { latest.current += 1; reset(); setOpen(null); };
  const fail = (kind: Parameters<typeof failureText>[0]) => {
    setMessage(failureText(kind));
    if (kind === "notConnected") setStatus({ kind: "status", enabled: true, connected: false });
  };

  const connect = async () => {
    if (offline()) return setMessage(t.offline);
    const mine = ++latest.current;
    setBusy(true);
    const result = await connectGdocs(here ?? window.location.pathname, call);
    if (mine !== latest.current) return;
    setBusy(false);
    if (result.kind === "consent") { setConsent(result.authorizationUrl); setMessage(""); } else fail(result.kind);
  };
  const list = async () => {
    const ref = fileRef.trim();
    if (ref === "") return setMessage(t.import.noFileRef);
    if (!isFileRef(ref)) return setMessage(t.import.invalid);
    if (offline()) return setMessage(t.offline);
    const mine = ++latest.current;
    setBusy(true);
    setMessage("");
    const result = await cloudVersions(documentId, "google", ref, call);
    if (mine !== latest.current) return;
    setBusy(false);
    if (result.kind === "versions") setVersions(result.versions); else { setVersions(null); fail(result.kind); }
  };
  const look = async (versionId: string) => {
    if (offline()) return setMessage(t.offline);
    const mine = ++latest.current;
    setBusy(true);
    setMessage("");
    const result = await previewCloudVersion(documentId, "google", fileRef.trim(), versionId, call);
    if (mine !== latest.current) return;
    setBusy(false);
    if (result.kind === "preview") setPreview(result.preview); else fail(result.kind);
  };
  const confirm = async () => {
    if (!preview) return;
    if (offline()) return setMessage(t.offline);
    const mine = ++latest.current;
    setBusy(true);
    setMessage("");
    const stopped = await point(() => mine === latest.current);
    if (mine !== latest.current) return;
    if (stopped) { setBusy(false); return setMessage(stopped); }
    if (!editor || editor.isDestroyed || !editor.isEditable) {
      setBusy(false);
      return setMessage(importPointHr.readOnly);
    }
    // A native undo can still change the document behind the modal after the checkpoint.
    const checkpointDoc = editor.state.doc;
    const result = await confirmImport(documentId, preview, call);
    if (mine !== latest.current) return;
    setBusy(false);
    if (result.kind !== "confirmed") {
      if (result.kind === "expired" || result.kind === "changed") setPreview(null);
      return fail(result.kind);
    }
    if (editor.isDestroyed || !editor.isEditable || editor.state.doc !== checkpointDoc || !insertImported(editor, editorContent(preview.blocks))) {
      return setMessage(importPointHr.notInserted);
    }
    setDone(t.import.done(preview.words));
    announceImportConfirmed(documentId);
    close();
  };
  const send = async () => {
    if (offline()) return setMessage(t.offline);
    const mine = ++latest.current;
    setBusy(true);
    setMessage("");
    const result = await exportToGdocs(documentId, call);
    if (mine !== latest.current) return;
    setBusy(false);
    if (result.kind === "exported") setExported({ documentUrl: result.documentUrl, revision: result.revision }); else fail(result.kind);
  };

  const connectBlock = consent
    ? <p><a href={consent} rel="noreferrer">{t.connectNext}</a></p>
    : <><p>{t.connectNote}</p><Button disabled={busy} onClick={() => void connect()}>{t.connect}</Button></>;

  const importBody = !connected ? connectBlock : preview ? (
    <section aria-labelledby="gdocs-pregled" data-import-preview="">
      <h3 id="gdocs-pregled">{t.import.previewHeading}</h3>
      <p>{t.import.previewMeta(preview.fileName ?? "Google Docs", preview.words)}</p>
      <div tabIndex={0} role="region" aria-label={t.import.previewHeading}>
        {preview.blocks.map((block, index) => <p key={index}>{block.children.map((child) => child.text).join("")}</p>)}
      </div>
      <p>{importPointHr.note}</p>
    </section>
  ) : (
    <>
      <label htmlFor="gdocs-datoteka">{t.import.fileRef}</label>
      <input id="gdocs-datoteka" value={fileRef} disabled={busy} aria-describedby="gdocs-pomoc"
        onChange={(event) => { latest.current += 1; setBusy(false); setMessage(""); setFileRef(event.target.value); setVersions(null); }} />
      <p id="gdocs-pomoc">{t.import.fileRefHint}</p>
      <Button disabled={busy} onClick={() => void list()}>{t.import.list}</Button>
      {versions && (
        <div role="group" aria-label={t.import.versions}>
          <p>{versions.length === 0 ? t.import.none : t.import.partial}</p>
          <ul>
            {versions.map((version) => (
              <li key={version.versionId}>
                <span>{t.import.version(version.savedAt, version.byteLength)}</span>{" "}
                <Button tone="quiet" disabled={busy} onClick={() => void look(version.versionId)}>{t.import.preview}</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
  const importActions = preview
    ? <>
      <Button tone="quiet" disabled={busy} onClick={close}>{t.cancel}</Button>
      <Button busy={busy} disabled={busy} onClick={() => void confirm()}>{busy ? t.import.confirming : t.import.confirm}</Button>
    </>
    : undefined;
  /** While the confirmation request is pending the dialog cannot be dismissed: closing would discard its answer. */
  const confirming = busy && preview !== null;

  const exportBody = !connected ? connectBlock : exported ? (
    <div role="status">
      <p>{t.export.done}</p>
      <p>{t.export.revision(exported.revision)}</p>
      <p><a href={exported.documentUrl} target="_blank" rel="noreferrer noopener">{t.export.open}</a></p>
    </div>
  ) : busy ? <p role="status">{t.export.busy}</p> : null;
  const exportActions = connected && !exported
    ? <>
      <Button tone="quiet" onClick={close}>{t.cancel}</Button>
      <Button busy={busy} disabled={busy} onClick={() => void send()}>{message === "" ? t.export.start : t.export.retry}</Button>
    </>
    : undefined;

  return (
    <>
      <span role="status" className="sr-only">{done}</span>
      <div role="group" aria-label="Google Docs" data-gdocs="">
        {writable && <WorkRow icon="FileDown" title={t.importButton} onClick={show("import")} />}
        <WorkRow icon="CloudCheck" title={t.exportButton} onClick={show("export")} />
      </div>
      {open === "import" && (
        <Dialog sheet open title={t.import.title} onClose={confirming ? () => undefined : close} actions={importActions}>
          <p>{t.import.note}</p>
          {importBody}
          <p role="alert">{message}</p>
        </Dialog>
      )}
      {open === "export" && (
        <Dialog sheet open title={t.export.title} onClose={close} actions={exportActions}>
          <p>{t.export.note}</p>
          {exportBody}
          <p role="alert">{message}</p>
        </Dialog>
      )}
    </>
  );
}
