"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";

import { Button, FileInput, Select } from "@ductura/ui";

import { Rows } from "../pane/Pane";
import pane from "../pane/settings.module.css";

import look from "../../student/look/look.module.css";
import { announceFace } from "./own-face";
import { profileFaceMessages as t } from "./messages.hr";
import { checkFile, photoPort, toBase64, type PhotoPort, type ProfilePhoto } from "./photo";
import { presencePort, PRESENCE_STATUSES, presenceOf, type PresencePort, type PresenceStatus } from "./presence";

type Line = { readonly tone: "status" | "alert"; readonly text: string } | null;
const NONE = "none";

/** The words of a state, for the avatar's status line (SideShellPerson.status.label). */
export function statusLabel(status: PresenceStatus): string {
  return t.status.options[status];
}

/**
 * WEB-POSTAVKE-PROFIL: the two parts of the profile settings that are about the face of the account: the state
 * (Na mreži / Zauzet(a) / Odsutan(na), or none) and the picture (upload, remove). Both are read and kept by the
 * server only; nothing is shown as saved before the server answers (B-6), and the shell's avatar hears each answer.
 */
const REAL_PRESENCE = presencePort();
const REAL_PHOTO = photoPort();

export function ProfileFaceSettings({ presence = REAL_PRESENCE, photo = REAL_PHOTO, initials = "", compact = false, children }: {
  compact?: boolean;
  presence?: PresencePort; photo?: PhotoPort;
  /** What the avatar shows without a picture. */
  initials?: string;
  /** The person's name, beside the picture. */
  children?: ReactNode;
}) {
  return (
    <>
      <Photo port={photo} initials={initials}>{children}</Photo>
      <Status port={presence} compact={compact} />
    </>
  );
}

function Status({ port, compact }: { port: PresencePort; compact: boolean }) {
  const group = useId();
  const [kept, setKept] = useState<PresenceStatus | null | "loading" | "signedOut" | "unavailable">("loading");
  const [chosen, setChosen] = useState<string>(NONE);
  const changed = chosen !== (kept ?? NONE);
  const [saving, setSaving] = useState(false);
  const [line, setLine] = useState<Line>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setKept("loading");
    void port.read().then((read) => {
      if (!live) return;
      if (read.kind === "ready") {
        setKept(read.status);
        setChosen(read.status ?? NONE);
      } else setKept(read.kind);
    });
    return () => {
      live = false;
    };
  }, [port, attempt]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || !changed) return;
    const status = presenceOf(chosen === NONE ? null : chosen);
    if (status === undefined) return;
    setSaving(true);
    setLine(null);
    const saved = await port.save(status);
    setSaving(false);
    if (saved.kind === "saved") {
      setKept(saved.status);
      setChosen(saved.status ?? NONE);
      announceFace({ status: saved.status });
      setLine({ tone: "status", text: t.status.saved });
    } else setLine({ tone: "alert", text: saved.kind === "signedOut" ? t.status.signedOut : saved.kind === "unconfirmed" ? t.status.unconfirmed : t.status.failed });
  };

  const options = [{ value: NONE, label: t.status.options.none }, ...PRESENCE_STATUSES.map((value) => ({ value, label: t.status.options[value] }))];
  const unread = kept === "unavailable" || kept === "signedOut";
  return (
    <section className={pane.split}>
      <h3>{t.status.heading}</h3>
      <p className={pane.lead}>{t.status.hint}</p>
      {kept === "loading" ? <p role="status">{t.status.loading}</p>
        : unread ? (
          <>
            <p role="alert">{kept === "signedOut" ? t.status.signedOut : t.status.unavailable}</p>
            {kept === "unavailable" ? <Button type="button" onClick={() => setAttempt((n) => n + 1)}>{t.status.retry}</Button> : null}
          </>
        ) : (
          <form onSubmit={(event) => void save(event)}>
            {compact ? <fieldset className={pane.statusChoices} disabled={saving}>
              <legend>{t.status.label}</legend>
              {options.map(({value,label}) => <label key={value}>
                <input type="radio" name={group} value={value} checked={chosen === value}
                  onChange={() => {setChosen(value); setLine(null);}} />
                {label}
              </label>)}
            </fieldset> : <Rows><Select
              label={t.status.label}
              busy={saving}
              value={chosen}
              options={options}
              onChange={(event) => {
                setChosen(event.target.value);
                setLine(null);
              }}
            /></Rows>}
            <div className={pane.save}>
              {line === null ? null : <p role={line.tone}>{line.text}</p>}
              <Button type="submit" tone="secondary" busy={saving} disabled={!changed}>{saving ? t.status.saving : t.status.save}</Button>
            </div>
          </form>
        )}
    </section>
  );
}

function Photo({ port, initials, children }: { port: PhotoPort; initials: string; children: ReactNode }) {
  const inputId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [broken, setBroken] = useState<ProfilePhoto | null>(null);
  const [kept, setKept] = useState<ProfilePhoto | null | "loading" | "signedOut" | "unavailable">("loading");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [line, setLine] = useState<Line>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setKept("loading");
    void port.read().then((read) => {
      if (live) setKept(read.kind === "ready" ? read.photo : read.kind);
    });
    return () => {
      live = false;
    };
  }, [port, attempt]);

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.files?.[0] ?? null;
    setLine(null);
    const problem = next === null ? null : checkFile(next);
    if (problem !== null) {
      // A refused file is dropped at once, so "Spremi sliku" can never send it.
      event.target.value = "";
      setFile(null);
      setLine({ tone: "alert", text: t.photo[problem] });
    } else setFile(next);
  };

  const upload = async (event: FormEvent) => {
    event.preventDefault();
    if (file === null || busy !== null) return;
    setBusy("upload");
    setLine(null);
    let encoded: string;
    try {
      encoded = toBase64(new Uint8Array(await file.arrayBuffer()));
    } catch {
      setBusy(null);
      setLine({ tone: "alert", text: t.photo.failed });
      return;
    }
    const saved = await port.save(encoded);
    setBusy(null);
    if (saved.kind === "saved") {
      setKept(saved.photo);
      setFile(null);
      if (input.current !== null) input.current.value = "";
      announceFace({ photo: saved.photo });
      setLine({ tone: "status", text: t.photo.uploaded });
    } else setLine({ tone: "alert", text: saved.kind === "signedOut" ? t.photo.signedOut : saved.kind === "refused" ? t.photo.refused : saved.kind === "unconfirmed" ? t.photo.unconfirmed : t.photo.failed });
  };

  const remove = async () => {
    if (busy !== null) return;
    setBusy("remove");
    setLine(null);
    const removed = await port.remove();
    setBusy(null);
    if (removed.kind === "removed") {
      setKept(null);
      announceFace({ photo: null });
      setLine({ tone: "status", text: t.photo.removed });
    } else setLine({ tone: "alert", text: removed.kind === "signedOut" ? t.photo.signedOut : removed.kind === "unconfirmed" ? t.photo.removeUnconfirmed : t.photo.removeFailed });
  };

  const unread = kept === "unavailable" || kept === "signedOut";
  return (
    <section className={pane.split}>
      <div className={pane.face}>
        {kept !== null && typeof kept === "object" && kept !== broken ? <img onError={() => setBroken(kept)} src={kept.url} alt={t.photo.current} width={96} height={96} /> : <b aria-hidden="true">{initials}</b>}
        {children}
      </div>
      <h3>{t.photo.heading}</h3>
      <p className={pane.lead}>{t.photo.hint}{kept === null ? ` ${t.photo.empty}` : null}</p>
      {kept === "loading" ? <p role="status">{t.photo.loading}</p>
        : unread ? (
          <>
            <p role="alert">{kept === "signedOut" ? t.photo.signedOut : t.photo.unavailable}</p>
            {kept === "unavailable" ? <Button type="button" onClick={() => setAttempt((n) => n + 1)}>{t.photo.retry}</Button> : null}
          </>
        ) : (
          <>
            <form className={pane.upload} onSubmit={(event) => void upload(event)}>
              <label className={look.sr} htmlFor={inputId}>{t.photo.label}</label>
              <FileInput
                id={inputId}
                ref={input}
                accept="image/png,image/jpeg"
                labels={{ choose: t.photo.choose, none: t.photo.none, many: () => t.photo.none }}
                onChange={choose}
                disabled={busy !== null}
              />
              <Button type="submit" tone="secondary" busy={busy === "upload"} disabled={file === null || busy !== null}>{busy === "upload" ? t.photo.uploading : t.photo.upload}</Button>
              {kept === null ? null : <Button type="button" tone="secondary" busy={busy === "remove"} disabled={busy !== null} onClick={() => void remove()}>{busy === "remove" ? t.photo.removing : t.photo.remove}</Button>}
            </form>
            {line === null ? null : <p role={line.tone}>{line.text}</p>}
          </>
        )}
    </section>
  );
}
