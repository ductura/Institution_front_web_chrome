"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Button, RouteLoading, Select, TextArea, TextField } from "@ductura/ui";
import { StudentConfirmation } from "../StudentConfirmation";

import { createApi, goToSignIn } from "@/client/api";
import { appHref } from "../../../../../../src/components/shell/nav";
import { useHost } from "../../context";
import { useRegion } from "../../settings/region/use-region";
import { ListSkeleton } from "../../states/ListSkeleton";
import { LoadAlert } from "../../states/States";
import { useUnsentSource } from "../../shared/unsent/unsent-source";
import { ICONS, LookPage } from "../look/Look";
import look from "../look/look.module.css";
import study from "../study/study.module.css";
import styles from "./QualMaterialsPage.module.css";
import { qualMaterialsText as t } from "./messages.hr";
import { checkDraft, countText, KINDS, linesOf, type Draft, type FieldError } from "./model";
import {
  addMaterial, readMaterial, readMaterials, removeMaterial, type AddOutcome, type ListRead, type MaterialRow, type OneRead,
} from "./read";

type Api = ReturnType<typeof createApi>;
const defaultCall = (): Api => createApi();

const ADD_TEXT: Readonly<Record<Exclude<AddOutcome["kind"], "saved" | "signedOut">, string>> = {
  conflict: t.conflict, invalid: t.invalid, unknown: t.unknown,
};
const EMPTY_DRAFT: Draft = { title: "", kind: "interview", text: "" };

/**
 * Student: "Gradivo za kodiranje" (WEB-V18-KODIRANJE-GRADIVO). The student's own materials (an interview or a
 * note), adding one by typing or pasting, reading one, and deleting one after a confirmation. Private to the
 * student; another's material is "not found". No audio, no suggestion of codes (V18-3). Loading, error and
 * empty are three different states, and a note of success follows only the server's answer. `call` is for tests.
 */
export default function QualMaterialsPage({ call = defaultCall }: { call?: () => Api }) {
  const { base } = useHost();
  const region = useRegion("hr");
  const here = appHref(base, "/student/gradivo-za-kodiranje");
  const [list, setList] = useState<ListRead | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  // The new material stays while another one is being read.
  useUnsentSource((text) => (text === draft.title || text === draft.text ? { fill: true } : null));
  const [error, setError] = useState<{ field: string; error: FieldError } | null>(null);
  const [note, setNote] = useState<{ tone: "status" | "alert"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // What stands on the right: a material, or the form for a new one. Until the student chooses, the first material.
  const [chosen, setChosen] = useState<string | "new" | null>(null);
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const panel = useRef<HTMLElement>(null);
  const [asking, setAsking] = useState<MaterialRow | null>(null);

  useEffect(() => {
    let live = true;
    void readMaterials(call()).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      setList(result);
    });
    return () => { live = false; };
    // `call` and `here` are stable per visit; the attempt is what asks again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  // After a write the list is read again while the form stays locked, so a lost answer cannot be retried
  // before the page knows whether the server kept it.
  async function reconcile() {
    const result = await readMaterials(call());
    if (result.kind === "signedOut") { goToSignIn(here); return; }
    setList(result);
  }
  const backLink = { href: appHref(base, "/student/moji-zadaci"), label: t.back };

  const page = (children: ReactNode, actions?: ReactNode) => <LookPage title={t.title} sub={t.lead} back={backLink} actions={actions}>{children}</LookPage>;

  if (list === null || list.kind === "signedOut") return page(<div className={look.state}><ListSkeleton label={t.loading} /></div>);
  if (list.kind === "unavailable") return page(<div className={look.state}><LoadAlert body={t.unavailable} retry={{ label: t.retry, onRetry: reload }} /></div>);
  const materials = list.materials;
  const shown = chosen === "new" ? undefined : materials.find((m) => m.id === chosen) ?? materials.find((m) => !gone.has(m.id));
  const fieldError = (field: string) => (error?.field === field ? t.errors[error.error] : undefined);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setNote(null);
    const checked = checkDraft(draft, materials.length);
    if (!checked.ok) { setError({ field: checked.field, error: checked.error }); return; }
    setError(null);
    setBusy(true);
    setChosen("new");
    const outcome = await addMaterial(call(), checked.value);
    if (outcome.kind === "signedOut") { setBusy(false); goToSignIn(here); return; }
    if (outcome.kind === "saved") {
      setNote({ tone: "status", text: t.saved });
      setDraft(EMPTY_DRAFT);
    } else {
      setNote({ tone: "alert", text: ADD_TEXT[outcome.kind] });
    }
    // The server may know something the page did not (a conflict, a lost answer): read again either way.
    await reconcile();
    if (outcome.kind === "saved") setChosen(outcome.material.id);
    setBusy(false);
  }

  async function confirmRemove(row: MaterialRow) {
    if (busy) return;
    setBusy(true);
    const outcome = await removeMaterial(call(), row.id);
    if (outcome.kind === "signedOut") { setBusy(false); goToSignIn(here); return; }
    setAsking(null);
    setChosen(null);
    if (outcome.kind === "removed") setNote({ tone: "status", text: t.removed });
    else if (outcome.kind === "notFound") setNote({ tone: "alert", text: t.gone });
    else setNote({ tone: "alert", text: t.removeUnknown });
    await reconcile();
    setBusy(false);
  }

  const show = (next: string | "new") => {
    setNote(null);
    setChosen(next);
    setGone(new Set());
    // On a phone the sheet stands under the list.
    requestAnimationFrame(() => panel.current?.scrollIntoView?.({ block: "nearest" }));
  };
  const writing = shown === undefined;
  return page(
    <>
      {note !== null && (note.tone === "alert" ? <p role="alert" className={look.told}>{note.text}</p> : <p role="status" className={look.told}>{note.text}</p>)}
      <div className={look.desk}>
        <section className={look.items} aria-label={t.listTitle}>
          <h2>{t.listTitle}</h2>
          {materials.length === 0 ? <div className={styles.none}><p><strong>{t.noMaterials.title}</strong></p><p className={study.fine}>{t.noMaterials.body}</p></div> : (
            <ul>
              {materials.map((m) => (
                <li key={m.id} data-testid="material">
                  <button type="button" className={`${look.row} ${styles.row}`} aria-expanded={shown?.id === m.id} onClick={() => show(m.id)}>
                    <Page note={m.kind === "note"} />
                    <span>
                      <strong>{m.title}</strong>
                      <span className={study.fine}>{t.kind[m.kind]}, {countText(m.charCount, t.charCount)}<br />{m.segmentCount === 0 ? t.noSegments : countText(m.segmentCount, t.segmentCount)}{m.locked ? `. ${t.locked}.` : ""}</span>
                    </span>
                    <span className={look.end}><time dateTime={m.createdOn} title={t.created.replace("{date}", region.date(m.createdOn))}>{region.date(m.createdOn)}</time></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section ref={panel} className={styles.panel}>
          {shown === undefined ? (
            <form className={`${study.sheet} ${styles.sheet}`} onSubmit={(event) => void send(event)} noValidate>
              <h2>{t.formTitle}</h2>
              {error?.field === "form" && <p role="alert">{t.errors[error.error]}</p>}
              <div className={styles.fields}>
                <TextField label={t.fieldTitle} value={draft.title} busy={busy} error={fieldError("title")} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                <Select label={t.fieldKind} disabled={busy} error={fieldError("kind")} value={draft.kind} options={KINDS.map((k) => ({ value: k, label: t.kind[k] }))}
                  onChange={(e) => setDraft({ ...draft, kind: e.target.value })} />
              </div>
              <TextArea label={t.fieldText} rows={14} busy={busy} hint={t.fieldTextHint} value={draft.text} error={fieldError("text")} onChange={(e) => setDraft({ ...draft, text: e.target.value })} />
              <div className={study.row}><button type="submit" className={`${look.btn} ${look.main}`} aria-disabled={busy || undefined} aria-busy={busy || undefined}>{busy ? t.saving : t.save}</button></div>
            </form>
          ) : (
            <>
              <div className={styles.top}>
                <div><h2>{shown.title}</h2>{shown.locked ? <p className={study.fine}>{t.lockedHint}</p> : null}</div>
                <a className={`${look.btn} ${look.main}`} href={appHref(base, `/student/kodiranje?gradivo=${shown.id}`)} aria-label={t.codeAria.replace("{title}", shown.title)}>{t.code}{ICONS.arrow}</a>
              </div>
              <Viewer key={shown.id} id={shown.id} call={call} here={here} onGone={() => { setChosen(null); setGone((ids) => new Set(ids).add(shown.id)); setNote({ tone: "alert", text: t.gone }); reload(); }} />
              <button type="button" className={`${look.link} ${styles.remove}`} disabled={busy} aria-label={t.removeAria.replace("{title}", shown.title)} onClick={() => setAsking(shown)}>{t.remove}</button>
            </>
          )}
        </section>
      </div>
      <StudentConfirmation
        open={asking !== null} title={t.confirmTitle} dismissible={!busy} onClose={() => setAsking(null)}
        actions={asking === null ? null : (
          <>
            <Button tone="quiet" disabled={busy} onClick={() => setAsking(null)}>{t.confirmNo}</Button>
            <Button tone="danger" busy={busy} onClick={() => void confirmRemove(asking)}>{busy ? t.removing : t.confirmYes}</Button>
          </>
        )}
      >
        {asking !== null && (
          <p>
            {asking.segmentCount === 0 ? t.confirmBodyNone.replace("{title}", asking.title)
              : t.confirmBody.replace("{title}", asking.title).replace("{segments}", String(asking.segmentCount))}
          </p>
        )}
      </StudentConfirmation>
    </>,
    writing ? null : <button type="button" className={look.btn} onClick={() => show("new")}>{ICONS.plus}{t.formTitle}</button>,
  );
}

/** The first page of a material: a talk between two for an interview, plain lines for a note. */
const Page = ({ note }: { note: boolean }) => (
  <svg className={styles.page} viewBox="0 0 24 32" aria-hidden="true">
    <path d="M.5 0H19L24 5V31.500a.5.5 0 0 1-.5.5H.5a.5.5 0 0 1-.5-.5V.5A.5.5 0 0 1 .5 0Z" />
    {note ? <path d="M4 10h15M4 14h16M4 18h14M4 22h16M4 26h9" /> : <path d="M4 9.500h7M7 13h13M7 16h9M4 20.500h7M7 24h13M7 27h6" />}
  </svg>
);

function Viewer({ id, call, here, onGone }: { id: string; call: () => Api; here: string; onGone: () => void }) {
  const [read, setRead] = useState<OneRead | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    void readMaterial(call(), id).then((result) => {
      if (!live) return;
      if (result.kind === "signedOut") goToSignIn(here);
      if (result.kind === "notFound") { onGone(); return; }
      setRead(result);
    });
    return () => { live = false; };
    // `call`, `here` and `onGone` are stable per visit; the attempt and the id are what ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, id]);

  return (
    <div className={`${study.sheet} ${styles.sheet}`}>
      {read === null || read.kind === "signedOut" || read.kind === "notFound" ? <RouteLoading label={t.loadingOne} />
        : read.kind === "unavailable" ? <LoadAlert body={t.oneUnavailable} retry={{ label: t.retry, onRetry: () => setAttempt((n) => n + 1) }} />
          : (
            <div data-testid="material-text" className={styles.text}>
              {linesOf(read.material.text).map((line, index) => (line === "" ? null : <p key={index} data-line={index}>{line}</p>))}
            </div>
          )}
    </div>
  );
}
