"use client";

// PROC-DODATAK-WORD: the task pane "Ductura" in Word. Pairing by code, a sign that stays at the top of the pane
// for as long as the document is linked ("Ductura bilježi ovaj dokument"), the button that ends the link, and
// the list of what this computer sent. Office.js and the client are handed in (`start`, `connect`), so the pane
// is tested with a fake Office (test/lazni-office.ts) and the page wires the real ones (OknoWord.tsx).
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Card, CodeField, Dialog, Notice, PageState } from "@ductura/ui";

import { dodatakWordEn } from "./messages.en";
import { dodatakWordHr, type DodatakWordText } from "./messages.hr";
import type { LinkedDocument, OfficeStart } from "./office";
import type { SentEntry } from "./pohrana";
import type { Pane, PaneState } from "./stroj";
import styles from "./Okno.module.css";

export type OknoProps = {
  readonly start: () => Promise<OfficeStart>;
  readonly connect: (document: LinkedDocument) => Pane;
};

export function textOf(language: "hr" | "en"): DodatakWordText {
  return language === "hr" ? dodatakWordHr : dodatakWordEn;
}

/** "{n} znakova" with the Croatian plural (one, few, many); English has two forms. */
export function charactersOf(t: DodatakWordText, n: number): string {
  const tens = n % 100;
  const ones = n % 10;
  const form = ones === 1 && tens !== 11 ? t.sentCharactersOne : ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? t.sentCharactersFew : t.sentCharacters;
  return form.replace("{n}", n.toLocaleString(t === dodatakWordHr ? "hr-HR" : "en-GB"));
}

function timeOf(iso: string, language: "hr" | "en"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat(language === "hr" ? "hr-HR" : "en-GB", { dateStyle: "short", timeStyle: "short" }).format(date);
}

const RECORDING_TEXT: Readonly<Record<Exclude<PaneState["recording"], "recording">, keyof DodatakWordText>> = {
  waiting: "waiting", tooLong: "tooLong", unsendable: "unsendable", refused: "refused",
};

function SentList({ sent, t, language }: { sent: readonly SentEntry[]; t: DodatakWordText; language: "hr" | "en" }) {
  return (
    <Card level={2} title={t.sentTitle}>
      {sent.length === 0 ? <p>{t.sentEmpty}</p> : (
        <ul className={styles.list} data-testid="sent-list">
          {sent.map((entry) => (
            <li key={entry.recordId} data-testid="sent-entry">
              <time dateTime={entry.receivedAt}>{timeOf(entry.receivedAt, language)}</time>
              {" · "}{t.sentSnapshot}{" · "}<span className={styles.number}>{charactersOf(t, entry.characters)}</span>
            </li>
          ))}
        </ul>
      )}
      <p>{t.sentNote}</p>
    </Card>
  );
}

export function Okno({ start, connect }: OknoProps) {
  const [office, setOffice] = useState<OfficeStart | null>(null);
  const [pane, setPane] = useState<Pane | null>(null);
  const [state, setState] = useState<PaneState | null>(null);
  const [code, setCode] = useState("");
  const [confirming, setConfirming] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    let live = true;
    let made: Pane | null = null;
    let unsubscribe: (() => void) | null = null;
    void start().then((result) => {
      if (!live) return;
      setOffice(result);
      if (result.kind !== "ready") return;
      made = connect(result.document);
      unsubscribe = made.subscribe(setState);
      setPane(made);
      setState(made.getState());
    });
    return () => {
      live = false;
      unsubscribe?.();
      void made?.close();
    };
    // `start` and `connect` are fixed for the life of the pane.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const language = state?.language ?? "hr";
  const t = textOf(language);

  if (office === null || (office.kind === "ready" && (pane === null || state === null))) {
    return <main id="sadrzaj" className={styles.pane} lang={language}><PageState kind="loading" label={t.loading} /></main>;
  }
  if (office.kind !== "ready" || pane === null || state === null) {
    return (
      <main id="sadrzaj" className={styles.pane} lang={language}>
        <h1>{t.title}</h1>
        <Card level={2} title={t.notWordTitle}><p>{t.notWordBody}</p></Card>
      </main>
    );
  }

  const paired = state.phase === "paired";
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void pane.submitCode(code).then(() => {
      if (pane.getState().phase === "unpaired") form.current?.querySelector("input")?.focus();
      else setCode("");
    });
  };
  const codeError = state.codeError === null ? undefined
    : state.codeError === "invalid" ? t.codeInvalid : state.codeError === "wrong" ? t.codeWrong : t.codeUnavailable;

  return (
    <main id="sadrzaj" className={styles.pane} lang={language}>
      {paired && (
        <div className={styles.sign} role="status" data-testid="recording-sign">
          <strong>{t.recording}</strong>
          <span>{state.recording === "recording" ? t.recordingDetail : t[RECORDING_TEXT[state.recording]]}</span>
        </div>
      )}
      <h1>{t.title}</h1>
      {state.unsaved && <Notice>{t.unsaved}</Notice>}
      {!paired && state.ended !== null && <Notice tone="warn">{state.ended === "here" ? t.endedHere : t.endedRevoked}</Notice>}
      {!paired && (
        <Card level={2} title={t.pairTitle}>
          <p>{t.pairLead}</p>
          <form ref={form} onSubmit={submit} noValidate>
            <CodeField
              label={t.codeLabel}
              hint={t.codeHint}
              error={codeError}
              busy={state.phase === "pairing"}
              value={code}
              maxLength={16}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setCode(event.target.value)}
              action={<Button type="submit" busy={state.phase === "pairing"}>{state.phase === "pairing" ? t.pairing : t.pair}</Button>}
            />
          </form>
        </Card>
      )}
      <Card level={2} title={t.whatTitle}>
        <ul className={styles.list}>
          <li>{t.whatSent}</li>
          <li>{t.whatNever}</li>
          <li>{t.whatSee}</li>
        </ul>
      </Card>
      <SentList sent={state.sent} t={t} language={language} />
      {paired && (
        <div className={styles.end}>
          <Button tone="danger" onClick={() => setConfirming(true)}>{t.disconnect}</Button>
        </div>
      )}
      <Dialog
        open={confirming}
        title={t.disconnectTitle}
        onClose={() => setConfirming(false)}
        actions={(
          <>
            <Button tone="quiet" onClick={() => setConfirming(false)}>{t.cancel}</Button>
            <Button tone="danger" onClick={() => { setConfirming(false); void pane.disconnect(); }}>{t.disconnect}</Button>
          </>
        )}
      >
        <p>{t.disconnectBody}</p>
      </Dialog>
    </main>
  );
}
