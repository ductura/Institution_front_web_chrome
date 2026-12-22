"use client";

import { Button, Card, Checkbox, FileInput, KeyValueList, PageFrame, TextArea, TextField } from "@ductura/ui";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import { useHost } from "../../context";
import fields from "../../shared/form/form-fields.module.css";
import { brandFromBranding, sameOriginLogo } from "../../institution-branding";
import styles from "./institution-branding.module.css";
import { institutionBrandingMessages as t } from "./messages.hr";
import { readBranding, saveBranding, type Branding, type BrandingState } from "./read";
import { checkLogoFile, toBase64, type LogoCheck } from "./upload";

type Chosen = Extract<LogoCheck, { ok: true }> & { readonly name: string };
const trimmedOrNull = (value: string) => (value.trim() === "" ? null : value.trim());

/**
 * WEB-USTANOVA-ZNAK: the institution's display mark. Read by everyone with a session of the
 * institution; written only by its administrator (the server decides, and the screen is read-only
 * for any other role). A saved mark is announced as a status; a refused file, a problem in the form, a refusal and
 * an unknown outcome as an alert.
 */
export default function InstitutionBrandingPage() {
  const { role } = useHost();
  const [view, setView] = useState<BrandingState | { kind: "loading" }>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void readBranding().then((result) => { if (active) setView(result); });
    return () => { active = false; };
  }, [attempt]);

  return (
    <section className="page" data-role={role ?? undefined}>
      <PageFrame title={t.title} lede={t.lead}>
        {view.kind === "loading" && <Card title={t.formTitle} level={2} busy />}
        {view.kind === "denied" && <Card title={t.formTitle} level={2} error={t.denied} />}
        {view.kind === "unavailable" && (
          <>
            <Card title={t.formTitle} level={2} error={t.unavailable} />
            <Button onClick={() => { setView({ kind: "loading" }); setAttempt((n) => n + 1); }}>{t.retry}</Button>
          </>
        )}
        {view.kind === "ready" && <BrandingForm initial={view.branding} canEdit={role === "admin"} />}
      </PageFrame>
    </section>
  );
}

function BrandingForm({ initial, canEdit }: { initial: Branding; canEdit: boolean }) {
  const [saved, setSaved] = useState<Branding>(initial);
  const [label, setLabel] = useState(initial.shortLabel ?? "");
  const [nameHr, setNameHr] = useState(initial.universityNameHr ?? "");
  const [nameEn, setNameEn] = useState(initial.universityNameEn ?? "");
  const [sourceUrl, setSourceUrl] = useState(initial.sourceUrl ?? "");
  const [note, setNote] = useState(initial.permissionNote ?? "");
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [problems, setProblems] = useState<{ file?: string; label?: string; source?: string; note?: string }>({});
  const [said, setSaid] = useState<{ role: "status" | "alert"; text: string } | null>(null);
  const setAlert = (text: string) => setSaid(text === "" ? null : { role: "alert", text });
  const [busy, setBusy] = useState(false);
  const [fileRound, setFileRound] = useState(0);
  const fileId = useId();
  const picked = useRef(0);

  const choose = async (file: File | undefined) => {
    const round = ++picked.current;
    setAlert("");
    if (file === undefined) { setChosen(null); setProblems((p) => ({ ...p, file: undefined })); return; }
    const check = await checkLogoFile(file);
    // A slower check of an earlier choice never replaces a later one.
    if (round !== picked.current) return;
    if (!check.ok) {
      const message = t.upload[check.problem];
      setChosen(null);
      setProblems((p) => ({ ...p, file: message }));
      setAlert(message);
      return;
    }
    setChosen({ ...check, name: file.name });
    setProblems((p) => ({ ...p, file: undefined }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || !canEdit) return;
    const found: typeof problems = {};
    if (label.trim() === "" || label.trim().length > 6) found.label = t.problems.labelEmpty;
    if (sourceUrl.trim() !== "" && !/^https:\/\/\S+$/.test(sourceUrl.trim())) found.source = t.problems.sourceUrl;
    if (note.trim().length > 500) found.note = t.problems.permissionLong;
    else if (chosen !== null && note.trim() === "") found.note = t.problems.permissionNeeded;
    // A PUT replaces the whole mark and the saved picture cannot be read back, so keeping it means choosing it again.
    if (saved.logo !== null && chosen === null && !removeLogo) found.file = t.problems.keepLogo;
    setProblems(found);
    const first = found.label ?? found.source ?? found.note ?? found.file;
    if (first !== undefined) { setAlert(first); return; }

    const sentRound = picked.current;
    setBusy(true);
    setAlert("");
    const outcome = await saveBranding({
      shortLabel: label.trim(),
      universityNameHr: trimmedOrNull(nameHr),
      universityNameEn: trimmedOrNull(nameEn),
      sourceUrl: trimmedOrNull(sourceUrl),
      permissionNote: trimmedOrNull(note),
      logoMediaType: chosen === null ? null : chosen.mediaType,
      logoBase64: chosen === null ? null : toBase64(chosen.bytes),
    });
    setBusy(false);
    if (outcome.kind === "saved") {
      setSaved(outcome.branding);
      // Only the sent picture is done with: one chosen while the save was on its way stays.
      setChosen((now) => (now === chosen ? null : now));
      setRemoveLogo(false);
      setProblems({});
      // The fields and the preview show what the server now holds; the file field forgets the sent file's name.
      setLabel(outcome.branding.shortLabel ?? "");
      setNameHr(outcome.branding.universityNameHr ?? "");
      setNameEn(outcome.branding.universityNameEn ?? "");
      setSourceUrl(outcome.branding.sourceUrl ?? "");
      setNote(outcome.branding.permissionNote ?? "");
      if (picked.current === sentRound) setFileRound((n) => n + 1);
    }
    if (outcome.kind === "saved") setSaid({ role: "status", text: t.outcome.saved });
    else setAlert(t.outcome[outcome.kind]);
  };

  const changed = label.trim() !== (saved.shortLabel ?? "") || nameHr.trim() !== (saved.universityNameHr ?? "")
    || nameEn.trim() !== (saved.universityNameEn ?? "");

  return (
    <>
      <div className={styles.layout}>
        <div className={styles.side}>
          <Card title={t.previewTitle} level={2}>
            <Preview saved={saved} chosen={chosen} removeLogo={removeLogo} changed={changed}
              label={label} nameHr={nameHr} nameEn={nameEn} />
          </Card>
        </div>
        <div className={styles.main}>
          <Card title={t.formTitle} level={2}>
        <form className={fields.fields} onSubmit={(event) => { void submit(event); }} noValidate>
          {!canEdit && <p>{t.readOnly}</p>}
          <TextField label={t.label} hint={t.labelHint} value={label} maxLength={6} readOnly={!canEdit}
            error={problems.label} onChange={(e) => setLabel(e.target.value)} />
          <TextField label={t.nameHr} hint={t.nameHint} value={nameHr} maxLength={200} readOnly={!canEdit}
            onChange={(e) => setNameHr(e.target.value)} />
          <TextField label={t.nameEn} hint={t.nameHint} value={nameEn} maxLength={200} readOnly={!canEdit}
            onChange={(e) => setNameEn(e.target.value)} />
          {canEdit && (
            <div className={styles.file}>
              <label htmlFor={fileId}>{t.file}</label>
              <FileInput key={fileRound} id={fileId} accept="image/png,image/webp" aria-describedby={`${fileId}-note`}
                aria-invalid={problems.file ? true : undefined}
                onChange={(e) => { void choose(e.target.files?.[0]); }} />
              <p id={`${fileId}-note`} className={styles.note} data-error={problems.file ? "" : undefined}>
                {problems.file ?? (chosen === null ? t.fileHint : t.fileChosen
                  .replace("{name}", chosen.name).replace("{type}", chosen.mediaType === "image/png" ? "PNG" : "WebP")
                  .replace("{size}", String(Math.max(1, Math.round(chosen.bytes.length / 1024))))
                  .replace("{width}", String(chosen.width)).replace("{height}", String(chosen.height)))}
              </p>
              {saved.logo !== null && (
                <Checkbox label={t.removeLogo} checked={removeLogo} disabled={busy} onChange={(e) => setRemoveLogo(e.target.checked)} />
              )}
            </div>
          )}
          <TextField label={t.sourceUrl} hint={t.sourceHint} value={sourceUrl} maxLength={2000} readOnly={!canEdit}
            error={problems.source} inputMode="url" onChange={(e) => setSourceUrl(e.target.value)} />
          <TextArea label={t.permission} hint={t.permissionHint} value={note} maxLength={500} readOnly={!canEdit}
            error={problems.note} onChange={(e) => setNote(e.target.value)} />
          {canEdit && <div className={fields.actions}><Button type="submit" busy={busy} busyLabel={t.saving}>{t.save}</Button></div>}
        </form>
      </Card>
        </div>
      </div>
      <p role="status" aria-live="polite" aria-atomic="true">{said?.role === "status" ? said.text : ""}</p>
      <p role="alert">{said?.role === "alert" ? said.text : ""}</p>
    </>
  );
}

type PreviewProps = {
  saved: Branding;
  chosen: Chosen | null;
  removeLogo: boolean;
  changed: boolean;
  label: string;
  nameHr: string;
  nameEn: string;
};

/**
 * The mark as the loading screen will show it, following the form as it is typed: the chosen picture
 * (drawn, not linked), else the saved one unless it is being removed, else the label; and the name of
 * the university in both interface languages. It reads the form only and sends nothing.
 */
function Preview({ saved, chosen, removeLogo, changed, label, nameHr, nameEn }: PreviewProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  useEffect(() => {
    if (chosen === null || canvas.current === null || typeof createImageBitmap !== "function") return;
    let active = true;
    const target = canvas.current;
    void createImageBitmap(new Blob([chosen.bytes as BlobPart], { type: chosen.mediaType })).then((bitmap) => {
      const context = active ? target.getContext("2d") : null;
      if (context !== null) {
        context.clearRect(0, 0, target.width, target.height);
        context.drawImage(bitmap, 0, 0, target.width, target.height);
      }
      bitmap.close();
    }, () => undefined);
    return () => { active = false; };
  }, [chosen]);

  // The same reading of the fields as the loading screen's (brandFromBranding), so the two agree.
  const draft = { ...saved, shortLabel: label, universityNameHr: nameHr, universityNameEn: nameEn, logo: null };
  const hr = brandFromBranding(draft, "hr");
  const en = brandFromBranding(draft, "en");
  const logo = removeLogo ? null : saved.logo;

  let mark;
  let caption: string;
  if (chosen !== null) {
    const scale = Math.min(1, 280 / chosen.width, 84 / chosen.height);
    mark = <canvas ref={canvas} role="img" className={styles.logo} aria-label={t.previewLogoAlt}
      width={Math.max(1, Math.round(chosen.width * scale))} height={Math.max(1, Math.round(chosen.height * scale))} />;
    caption = t.previewPending;
  } else if (logo !== null) {
    // DIZ-POPR-ZNAK: same address check as the loading screen, and a calm text instead of a broken picture.
    mark = !sameOriginLogo(logo) || failedUrl === logo.url
      ? <p>{t.previewLogoBroken}</p>
      : <img src={logo.url} width={logo.width} height={logo.height} alt={t.previewLogoAlt} className={styles.logo}
          onError={() => setFailedUrl(logo.url)} />;
    caption = changed ? t.previewUnsaved : t.previewSaved;
  } else {
    mark = <p className={styles.label}>{hr.mark}</p>;
    caption = saved.logo !== null ? t.previewRemoving
      : changed ? t.previewUnsaved
        : saved.shortLabel === null ? t.previewNone : t.previewSaved;
  }

  return (
    <div className={styles.preview}>
      <figure className={styles.figure}>
        {mark}
        <figcaption>{caption}</figcaption>
      </figure>
      <KeyValueList items={[
        { id: "hr", label: t.previewNameHr, value: hr.university ?? t.previewNoName },
        { id: "en", label: t.previewNameEn, value: en.university === null ? t.previewNoName : <span lang="en">{en.university}</span> },
      ]} />
    </div>
  );
}
