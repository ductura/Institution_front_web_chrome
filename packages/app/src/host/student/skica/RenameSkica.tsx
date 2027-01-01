"use client";
import { useRef, useState, type FormEvent } from "react";
import { skicaText as t } from "./messages.hr";
import styles from "./RenameSkica.module.css";

/** The skica's title, changed where it is shown. `save` answers with what went wrong, or with nothing. */
export function RenameSkica({ title, suggested, save }: { title: string; suggested: string; save: (title: string) => Promise<string | null> }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    setError(null);
    requestAnimationFrame(() => opener.current?.focus({ preventScroll: true }));
  };
  if (!open) return <button ref={opener} type="button" className={styles.open} onClick={() => setOpen(true)}>{t.rename}</button>;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next = field.current?.value.trim() ?? "";
    if (next === "") { setError(t.nameMissing); field.current?.focus(); return; }
    if (next === title) return close();
    setBusy(true);
    const problem = await save(next);
    setBusy(false);
    if (problem === null) close();
    else setError(problem);
  };
  return (
    <form className={styles.name} noValidate onSubmit={submit} onKeyDown={(event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      if (!busy) close();
    }}>
      <input ref={field} autoFocus onFocus={(event) => event.target.select()} defaultValue={suggested} placeholder={t.nameLabel}
        aria-label={t.nameLabel} maxLength={200} disabled={busy} aria-invalid={error !== null || undefined} />
      <button type="submit" disabled={busy}>{busy ? t.waiting : t.saveName}</button>
      <button type="button" disabled={busy} onClick={close}>{t.cancel}</button>
      {error === null ? null : <span role="alert">{error}</span>}
    </form>
  );
}
