"use client";

// ED-NOV-02: what goes with the work into a repository: titles, abstracts and keywords by language, funding, a
// statement and the access. The student's own, and no part of the work or of its grade. The faculty's rules stand
// beside the fields and hold nothing back; only what the server would refuse is stopped before it is sent.
import { Button, Notice, Select, TextArea, TextField } from "@ductura/ui";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { createApi, signInHref } from "../../../../../../src/client/api";
import { copyStorage } from "../../editor/save-status/recovery";
import { shellScope } from "../../shell-session";
import { useFocusAfterWrite } from "../../shared/actions/focus-after-write";
import { keepUnsent, type UnsentField } from "../../shared/unsent/unsent-text";
import type { SectionViewProps, ThesisSectionDef } from "../model";
import { StaleNote, useSectionValue } from "../section-value";
import { repositoryHr } from "../stage/repository-messages.hr";
import styles from "./details.module.css";
import { detailsHr as t } from "./messages.hr";
import { LANGUAGES_MAX, countsOf, detailsOf, draftOf, problemsOf, ruleTexts, sameDetails, type Draft, type Licence, type Row } from "./model";
import { readDetails, saveDetails, type Call, type Kept, type Rule } from "./read";

/**
 * A draft and the version it was started from, so a later save never silently replaces a newer record. `conflict`
 * says that the version moved on under the draft: the student is told before the next save, also in a reopened panel.
 */
type Typed = { readonly draft: Draft; readonly version: number; readonly conflict?: boolean };
// The panel is unmounted with its card and drawer; what is typed waits here, for the same person and the same page.
const waiting = new Map<string, Typed>();

/** Asks before the page is left while a text waits, whether or not the panel is open. */
function askBeforeLeaving(event: BeforeUnloadEvent) {
  const scope = shellScope();
  if ([...waiting.keys()].some((place) => scope === null || place.startsWith(`${scope}:`))) event.preventDefault();
}
function hold(place: string, typed: Typed | null) {
  if (typed === null) waiting.delete(place); else waiting.set(place, typed);
  if (waiting.size > 0) window.addEventListener("beforeunload", askBeforeLeaving);
  else window.removeEventListener("beforeunload", askBeforeLeaving);
}

const nameOf = (language: string) => t.languages[language] ?? language;
const labelOf = (text: string, language: string) => text.replace("{language}", nameOf(language));
const LICENCES = Object.entries(repositoryHr.licences).map(([value, label]) => ({ value, label }));
const here = () => window.location.pathname + window.location.search;

/** "Riječi: 120. Pravilo: od 150 do 300. Broj je izvan te granice." */
function countHint(field: Rule["field"], row: Row, language: string, rules: readonly Rule[]): string {
  return countsOf(field, row, language, rules).map(({ unit, count, rule, outside }) => {
    const said = `${t.units[unit]}: ${count}.`;
    if (rule === null) return said;
    const limit = rule.min === null ? t.limit.max : rule.max === null ? t.limit.min : t.limit.range;
    const bounds = limit.replace("{min}", String(rule.min)).replace("{max}", String(rule.max));
    return `${said} ${rule.recommended ? t.recommendation : t.rule}: ${bounds}.${outside ? ` ${t.outside}` : ""}`;
  }).join(" ");
}

/** The typed texts that differ from the saved ones, under the labels of their fields. */
function changedTexts(draft: Draft, saved: Draft): UnsentField[] {
  const texts = (of: Draft) => [
    ...of.rows.flatMap(({ language, title, abstract, keywords }) =>
      [[labelOf(t.titleOf, language), title], [labelOf(t.abstractOf, language), abstract], [labelOf(t.keywordsOf, language), keywords]] as const),
    [t.funding, of.funding] as const, [t.statement, of.statement] as const,
  ];
  const before = new Map(texts(saved));
  return texts(draft).filter(([label, text]) => text.trim() !== "" && before.get(label) !== text).map(([label, text]) => ({ label, text, fill: true }));
}

export function RepositoryDetailsView({ documentId, value: first, reload, call = createApi() }: SectionViewProps<Kept> & { call?: Call }) {
  const section = useSectionValue(first, () => readDetails(call, documentId), reload);
  const { value } = section;
  const scope = shellScope();
  const place = scope === null ? null : `${scope}:${documentId}`;
  const fresh = (kept: Kept): Typed => ({ draft: draftOf(kept.details, kept.required), version: kept.version });
  const [typed, setTyped] = useState<Typed>(() => (place === null ? undefined : waiting.get(place)) ?? fresh(first));
  const { draft } = typed;
  const dirty = !sameDetails(detailsOf(draft), value.details);
  const [open, setOpen] = useState(dirty);
  const [added, setAdded] = useState("");
  const [checks, setChecks] = useState(0);
  const [note, setNote] = useState<keyof typeof t.notes | null>(dirty && typed.conflict === true ? "conflict" : null);
  const [saving, setSaving] = useState(false);
  // A ref, not the state: two clicks in the same tick must send one request.
  const sending = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const kept = useRef<string | null>(null);
  const focus = useFocusAfterWrite<HTMLDivElement>(value);
  const problems = checks === 0 ? new Map<string, never>() : problemsOf(draft);

  useEffect(() => { if (checks > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, [checks]);
  // Without a known person nothing waits outside the panel, so the open panel asks itself.
  useEffect(() => {
    if (!dirty || place !== null) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty, place]);

  const take = (next: Typed) => {
    setTyped(next);
    if (place !== null) hold(place, sameDetails(detailsOf(next.draft), value.details) ? null : next);
  };
  // An answer can come after the panel was closed, opened again and typed in: that newer text is not this one's to touch.
  const mine = () => place !== null && waiting.get(place)?.draft === draft;
  const settle = (next: Kept) => {
    section.set(next);
    setTyped(fresh(next));
    setChecks(0);
    if (place !== null && mine()) hold(place, null);
  };
  const edit = (change: Partial<Draft>) => {
    if (sending.current) return;
    setOpen(true);
    setNote(null);
    take({ version: typed.version, draft: { ...draft, ...change } });
  };
  const editRow = (language: string, change: Partial<Row>) =>
    edit({ rows: draft.rows.map((row) => (row.language === language ? { ...row, ...change } : row)) });

  /** Once for the same text, so pressing again after the session ended does not leave two copies. */
  function keep(): "expiredKept" | "expiredLost" | "expired" {
    const fields = changedTexts(draft, draftOf(value.details, value.required));
    if (fields.length === 0) return "expired";
    const text = JSON.stringify(fields);
    if (kept.current !== text) {
      if (scope === null || !keepUnsent(copyStorage(), scope, { path: here(), title: t.title, at: Date.now(), fields })) return "expiredLost";
      kept.current = text;
    }
    return "expiredKept";
  }

  async function write(): Promise<keyof typeof t.notes> {
    const details = detailsOf(draft);
    const outcome = await saveDetails(call, documentId, typed.version, details);
    if (outcome.kind === "done") { settle(outcome.result.body); return "saved"; }
    if (outcome.kind === "refused" && outcome.status === 401) return keep();
    if (outcome.kind === "refused" && outcome.status !== 409) return outcome.status === 404 ? "missing" : "refused";
    // Somebody was first, or the answer was lost: the record itself says which, and what is typed stays.
    const now = await section.refresh();
    if (now !== null && sameDetails(now.details, details)) { settle(now); return "saved"; }
    if (now === null || now.version === typed.version) return "unknown";
    const next = { draft, version: now.version, conflict: true };
    setTyped(next);
    if (place !== null && mine()) hold(place, next);
    return "conflict";
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending.current) return;
    if (problemsOf(draft).size > 0) { setNote("check"); setChecks((n) => n + 1); return; }
    if (!dirty) { setNote("unchanged"); return; }
    sending.current = true;
    setSaving(true);
    setNote(null);
    const said = await write();
    sending.current = false;
    setSaving(false);
    setNote(said);
    focus.answered();
  }

  const error = (key: string) => { const problem = problems.get(key); return problem === undefined ? undefined : t.problems[problem]; };
  const known = [...new Set([...Object.keys(t.languages), ...draft.rows.map((row) => row.language), ...(draft.language === "" ? [] : [draft.language])])];
  const options = known.map((language) => ({ value: language, label: nameOf(language) })).sort((a, b) => a.label.localeCompare(b.label, "hr"));
  const free = options.filter((option) => !draft.rows.some((row) => row.language === option.value));
  const expired = note === "expired" || note === "expiredKept" || note === "expiredLost";
  return (
    <div>
      <p data-testid="repository-details-state">{dirty ? t.unsaved : value.version === 0 ? t.empty : t.saved}</p>
      <details className={styles.details} open={open} onToggle={(event) => setOpen(event.currentTarget.open)} data-testid="repository-details">
        <summary>{t.open}</summary>
        <form ref={form} noValidate onSubmit={(event) => void submit(event)}>
          <p>{t.lead}</p>
          {value.required.length > 0 && (
            <div>
              <h4>{t.rules}</h4>
              <ul>{ruleTexts(value.required).map((rule, i) => (
                <li key={i}>{rule.text}{rule.recommended && ` (${t.recommended})`} <small className={styles.source}>
                  {rule.source.title}{rule.source.locator !== null && `, ${rule.source.locator}`}</small></li>
              ))}</ul>
            </div>
          )}
          <Select label={t.language} placeholder={t.notChosen} options={options} value={draft.language} busy={saving}
            onChange={(event) => edit({ language: event.currentTarget.value })} />
          {draft.rows.map((row) => (
            <div key={row.language} className={styles.language}>
              <TextField label={labelOf(t.titleOf, row.language)} value={row.title} busy={saving} error={error(`title:${row.language}`)}
                onChange={(event) => editRow(row.language, { title: event.currentTarget.value })} />
              <TextArea label={labelOf(t.abstractOf, row.language)} rows={5} value={row.abstract} busy={saving} error={error(`abstract:${row.language}`)}
                hint={countHint("abstracts", row, draft.language, value.required) || undefined}
                onChange={(event) => editRow(row.language, { abstract: event.currentTarget.value })} />
              <TextArea label={labelOf(t.keywordsOf, row.language)} rows={2} value={row.keywords} busy={saving} error={error(`keywords:${row.language}`)}
                hint={`${t.keywordsHint} ${countHint("keywords", row, draft.language, value.required)}`.trim()}
                onChange={(event) => editRow(row.language, { keywords: event.currentTarget.value })} />
            </div>
          ))}
          {draft.rows.length < LANGUAGES_MAX && (
            <div className={styles.add}>
              <Select label={t.addLanguage} placeholder={t.notChosen} options={free} value={added} busy={saving}
                onChange={(event) => setAdded(event.currentTarget.value)} />
              <Button tone="quiet" aria-disabled={added === ""} onClick={() => {
                if (added === "") return;
                edit({ rows: [...draft.rows, { language: added, title: "", abstract: "", keywords: "" }] });
                setAdded("");
              }}>{t.add}</Button>
            </div>
          )}
          <TextArea label={t.funding} rows={2} value={draft.funding} busy={saving} error={error("funding")}
            onChange={(event) => edit({ funding: event.currentTarget.value })} />
          <TextArea label={t.statement} rows={3} value={draft.statement} busy={saving} error={error("statement")}
            onChange={(event) => edit({ statement: event.currentTarget.value })} />
          <Select label={t.access} placeholder={t.notChosen} value={draft.kind} busy={saving}
            options={[{ value: "open", label: repositoryHr.access.open }, { value: "embargo", label: repositoryHr.access.embargo }]}
            onChange={(event) => edit({ kind: event.currentTarget.value as Draft["kind"] })} />
          {draft.kind === "embargo" && (
            <TextField type="date" label={t.until} value={draft.until} busy={saving} error={error("until")}
              onChange={(event) => edit({ until: event.currentTarget.value })} />
          )}
          {draft.kind !== "" && (
            <Select label={draft.kind === "open" ? t.licence : t.licenceLater} placeholder={t.notChosen} options={LICENCES} value={draft.licence}
              busy={saving} error={error("licence")} onChange={(event) => edit({ licence: event.currentTarget.value as "" | Licence })} />
          )}
          <Button type="submit" busy={saving}>{saving ? t.saving : t.save}</Button>
          {note !== null && (
            <div ref={focus.ref} tabIndex={-1}>
              <Notice tone={note === "saved" || note === "unchanged" ? "info" : "warn"}>
                <p>{t.notes[note]}{expired && <> <a href={signInHref(here())}>{t.signIn}</a></>}</p>
                {note === "conflict" && <Button tone="quiet" onClick={() => { settle(value); setNote(null); }}>{t.takeSaved}</Button>}
              </Notice>
            </div>
          )}
          <StaleNote section={section} />
        </form>
      </details>
    </div>
  );
}

export const section: ThesisSectionDef<Kept> = {
  id: "repository-details",
  order: 80,
  title: t.title,
  // The mentor does not fill this in: nothing is shown to them and no request is sent.
  read: async (documentId, role) => (role !== "student" ? { kind: "notFound" } : readDetails(createApi(), documentId)),
  View: (props) => <RepositoryDetailsView {...props} />,
};
