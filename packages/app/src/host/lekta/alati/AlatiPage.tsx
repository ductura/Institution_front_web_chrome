"use client";

import { InlineChoice } from "../../shared/InlineChoice";
import { PanelTabs, RowAction, Select, TextArea, TextField } from "@ductura/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { ICONS, LookPage } from "../../student/look/Look";
import look from "../../student/look/look.module.css";
import type { ToolKind } from "../tool/Drawing";
import { Sheet, fill } from "../tool/Tool";
import { useRemembered } from "../tool/remember";
import styles from "../tool/tool.module.css";
import { lookUpDoi, type DoiLookup } from "./data";
import { izvjestajMessages } from "../izvjestaj/messages.hr";
import { izvoriMessages } from "../izvori/messages.hr";
import { popravakMessages } from "../popravak/messages.hr";
import { povijestMessages } from "../povijest/messages.hr";
import { alatiMessages as t } from "./messages.hr";
import {
  CITATION_STYLES, LEVELS, SOURCE_TYPES, STATEMENT_KINDS, asKind, asLevel, asSort, asSourceType, asStyle, bibliographyText,
  composeCitation, composeStatement, composeTitlePage, countText, fieldsFor, inputFromLookup, loadTemplates, templatesHeavyLoaded, templateUnits, tidyBibliography,
  type BibSortMode, type CitationInput, type Level, type OfferedStyle, type StatementHeading,
} from "./model";

type Copy = "idle" | "done" | "failed";

/** Copies a text to the clipboard and says whether it worked (the clipboard can be refused). */
function CopyButton({ text }: { text: string }) {
  const [state, setState] = useState<Copy>("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState("done");
    } catch {
      setState("failed");
    }
  };
  return (
    <div className={styles.after}>
      <button type="button" className={look.btn} onClick={() => void copy()}>{t.copy}{ICONS.arrow}</button>
      <span role="status">{state === "done" ? t.copied : state === "failed" ? t.copyFailed : ""}</span>
    </div>
  );
}

/** The fields of a writing tool on the left, what it composes on the right. */
const Desk = ({ title, form, children }: { title: string; form: ReactNode; children: ReactNode }) => (
  <div className={styles.work}>
    <div className={styles.form}><h2>{title}</h2>{form}</div>
    <div>{children}</div>
  </div>
);
const Missing = ({ fields }: { fields: readonly string[] }) => fields.length === 0 ? null : <p>{fill(t.missingHint, { fields: fields.join(", ") })}</p>;

const LOOKUP_TEXT: Record<Exclude<DoiLookup["status"], "found">, string> = {
  not_found: t.citation.lookupNotFound, invalid: t.citation.lookupInvalid, limited: t.citation.lookupLimited,
  unavailable: t.citation.lookupUnavailable, offline: t.citation.lookupOffline,
};

function CitationTool() {
  const [type, setType] = useRemembered<CitationInput["type"]>("sourceType", "knjiga", SOURCE_TYPES);
  const [style, setStyle] = useRemembered<OfferedStyle>("style", "autor-godina", CITATION_STYLES);
  const [values, setValues] = useState<CitationInput>({ type: "knjiga" });
  const [doi, setDoi] = useState("");
  const [lookup, setLookup] = useState<"idle" | "busy" | DoiLookup["status"]>("idle");
  const set = (key: keyof CitationInput, value: string) => setValues((v) => ({ ...v, [key]: value }));
  const result = composeCitation({ ...values, type }, style);

  // The lookup field opens on request (look A: no empty field before it is asked for); Escape closes it.
  const [asking, setAsking] = useState(false);
  const part = useRef<HTMLDivElement>(null);
  const ask = (open: boolean) => {
    flushSync(() => setAsking(open));
    part.current?.querySelector<HTMLElement>(open ? "input" : "button")?.focus();
  };

  const search = async () => {
    setLookup("busy");
    const found = await lookUpDoi(doi);
    if (found.status === "found") {
      const next = inputFromLookup(found.source, found.doi);
      setType(next.type);
      setValues(next);
    }
    setLookup(found.status);
  };

  return (
    <Desk title={t.citation.heading} form={
      <>
        {!asking ? <div ref={part}><RowAction onClick={() => ask(true)}>{t.citation.lookupOpen}</RowAction></div> : (
        <div ref={part} className={styles.doi} onKeyDown={(e) => { if (e.key === "Escape" && !e.nativeEvent.isComposing) { e.preventDefault(); ask(false); } }}>
          <TextField label={t.citation.lookupLabel} name="doi" value={doi} onChange={(e) => setDoi(e.target.value)} hint={t.citation.lookupHeading} />
          <button type="button" className={look.btn} disabled={lookup === "busy" || doi.trim() === ""} onClick={() => void search()}>
            {lookup === "busy" ? t.citation.lookupBusy : <>{t.citation.lookupAction}{ICONS.arrow}</>}
          </button>
          <p role="status">{lookup === "found" ? t.citation.lookupDone : lookup === "idle" || lookup === "busy" ? "" : LOOKUP_TEXT[lookup]}</p>
        </div>
        )}
        <div className={styles.fields}>
          <Select label={t.citation.style} name="style" value={style} onChange={(e) => setStyle(asStyle(e.target.value))}
            options={CITATION_STYLES.map((s) => ({ value: s, label: t.citation.styles[s] }))} />
          <Select label={t.citation.sourceType} name="type" value={type} onChange={(e) => setType(asSourceType(e.target.value))}
            options={SOURCE_TYPES.map((s) => ({ value: s, label: t.citation.types[s] }))} />
          {inPairs(fieldsFor(type)).map((key) => (
            <div key={key} data-wide={WIDE.has(key) ? "" : undefined}>
              <TextField label={t.citation.fields[key as keyof typeof t.citation.fields] ?? key} name={key}
                value={String(values[key] ?? "")} onChange={(e) => set(key, e.target.value)}
                {...(key === "authors" ? { hint: t.citation.authorsHint } : {})} />
            </div>
          ))}
        </div>
      </>
    }>
      {result === null ? <p className={look.quiet} role="note">{t.citation.empty}</p> : (
        <>
          <Sheet paper title={t.citation.result}>
            <p className={styles.cite}>{result.citation}</p>
            {result.inText !== "" && <><h3>{t.citation.inText}</h3><p className={styles.cite}>{result.inText}</p></>}
          </Sheet>
          <CopyButton text={result.citation} />
          <Missing fields={result.missing} />
        </>
      )}
    </Desk>
  );
}

/** Fields that hold long text take the whole width of the form. */
const WIDE: ReadonlySet<string> = new Set(["authors", "title", "container", "editor", "url", "institution", "university", "faculty", "study", "subtitle"]);

/** The long fields first, each in its own line, then the short ones two in a line, with the place beside the publisher. */
const inPairs = <K extends string>(keys: readonly K[]): K[] => {
  const rank = (key: K) => (WIDE.has(key) ? 0 : key === "place" ? 1 : key === "publisher" ? 2 : 3);
  return [...keys].sort((a, b) => rank(a) - rank(b));
};

function BibliographyTool() {
  const [raw, setRaw] = useState("");
  const [sort, setSort] = useRemembered<BibSortMode>("sort", "alphabetical", ["alphabetical", "appearance"]);
  const result = tidyBibliography(raw, sort);
  return (
    <Desk title={t.bibliography.heading} form={
      <>
        <TextArea label={t.bibliography.input} name="bibliography" value={raw} rows={12} onChange={(e) => setRaw(e.target.value)} />
        <InlineChoice<string> label={t.bibliography.sort} value={sort} onChange={value => setSort(asSort(value))}
          options={[{ value: "alphabetical", label: t.bibliography.sorts.alphabetical }, { value: "appearance", label: t.bibliography.sorts.appearance }]} />
      </>
    }>
      {result === null ? <p className={look.quiet} role="note">{t.bibliography.empty}</p> : (
        <>
          <Sheet paper title={t.bibliography.result}>
            <p role="status">{fill(t.bibliography.summary, { input: result.inputCount, kept: result.entries.length, removed: result.duplicatesRemoved, issues: result.withIssues })}</p>
            <ol className={styles.cite}>
              {result.entries.map((e, i) => (
                <li key={`${i}-${e.text}`}>{e.text}{e.issues.length > 0 && <small> ({e.issues.join("; ")})</small>}</li>
              ))}
            </ol>
            {result.removedDuplicates.length > 0 && (
              <>
                <h3>{t.bibliography.removedHeading}</h3>
                <ul className={styles.plain}>{result.removedDuplicates.map((d, i) => <li key={`${i}-${d.text}`}>{fill(t.bibliography.removedLine, { text: d.text, kept: d.mappedTo })}</li>)}</ul>
              </>
            )}
          </Sheet>
          <CopyButton text={bibliographyText(result)} />
        </>
      )}
    </Desk>
  );
}

const UNITS = templateUnits();
const UNIT_IDS = ["", ...UNITS.map((u) => u.id)];

function TitlePageTool() {
  const [unit, setUnit] = useRemembered<string>("unit", "", UNIT_IDS);
  const [level, setLevel] = useRemembered<Level>("level", "seminar", LEVELS);
  const [v, setV] = useState<Record<string, string>>({ place: "", year: String(new Date().getFullYear()) });
  const f = t.titlePage.fields;
  const [templates, setTemplates] = useState<"loading" | "ready" | "failed">(templatesHeavyLoaded() ? "ready" : "loading");
  useEffect(() => {
    if (templates !== "loading") return;
    let live = true;
    void loadTemplates().then((ok) => { if (live) setTemplates(ok ? "ready" : "failed"); });
    return () => { live = false; };
  }, [templates]);
  const result = composeTitlePage({
    university: v.university, faculty: v.faculty, study: v.study, author: v.author, studentId: v.studentId, course: v.course,
    title: v.title, subtitle: v.subtitle, workType: t.titlePage.levels[level], mentor: v.mentor, comentor: v.comentor, place: v.place, year: v.year,
  }, unit, level);
  const field = (key: keyof typeof f) => (
    <div key={key} data-wide={WIDE.has(key) ? "" : undefined}>
      <TextField label={f[key]} name={key} value={v[key] ?? ""} onChange={(e) => setV((x) => ({ ...x, [key]: e.target.value }))} />
    </div>
  );
  return (
    <Desk title={t.titlePage.heading} form={
      <>
        <div className={styles.fields}>
          <div data-wide="">
            <Select label={t.titlePage.unit} name="unit" value={unit} placeholder={t.titlePage.unitNone} onChange={(e) => setUnit(e.target.value)}
              options={UNITS.map((u) => ({ value: u.id, label: u.name }))} />
          </div>
          <div data-wide="">
            <Select label={t.titlePage.level} name="level" value={level} onChange={(e) => setLevel(asLevel(e.target.value))}
              options={LEVELS.map((l) => ({ value: l, label: t.titlePage.levels[l] }))} />
          </div>
          {(Object.keys(f) as (keyof typeof f)[]).map(field)}
        </div>
        {templates === "failed" && <p>{t.titlePage.templatesFailed}</p>}
        {templates === "loading" && <p role="status">{t.titlePage.templatesLoading}</p>}
      </>
    }>
      {result === null ? <p className={look.quiet} role="note">{t.titlePage.empty}</p> : (
        <section aria-label={t.titlePage.preview}>
          <div className={styles.beside}>
            <h3>{t.titlePage.preview}</h3>
            <p role="note">
              {result.templateName !== null ? fill(t.titlePage.template, { name: result.templateName }) : t.titlePage.generic}
              {result.reused ? ` ${t.titlePage.reused}` : ""} {t.selectHint}
            </p>
            <Missing fields={result.model.missing} />
          </div>
          <div className={styles.page}>{result.model.lines.map((l, i) => <p key={`${i}-${l.role}`} data-role={l.role}>{l.text}</p>)}</div>
        </section>
      )}
    </Desk>
  );
}

function StatementTool() {
  const [kind, setKind] = useRemembered<StatementHeading>("statement", "Izjava o izvornosti", STATEMENT_KINDS);
  const [v, setV] = useState<Record<string, string>>({ workType: "Seminarski rad" });
  const f = t.statement.fields;
  const result = composeStatement({ heading: kind, author: v.author, workType: v.workType, title: v.title, place: v.place, date: v.date, jmbag: v.jmbag });
  return (
    <Desk title={t.statement.heading} form={
      <>
        <Select label={t.statement.kind} name="kind" value={kind} onChange={(e) => setKind(asKind(e.target.value))}
          options={STATEMENT_KINDS.map((k) => ({ value: k, label: t.statement.kinds[k] }))} />
        <div className={styles.fields}>
          {(Object.keys(f) as (keyof typeof f)[]).map((key) => (
            <div key={key} data-wide={WIDE.has(key) ? "" : undefined}>
              <TextField label={f[key]} name={key} value={v[key] ?? ""} onChange={(e) => setV((x) => ({ ...x, [key]: e.target.value }))} />
            </div>
          ))}
        </div>
        <p className={styles.private}>{t.statement.note}</p>
      </>
    }>
      {result !== null && (
        <section aria-label={t.statement.preview}>
          <div className={styles.beside}>
            <h3>{t.statement.preview}</h3>
            <p role="note">{t.selectHint}</p>
            <Missing fields={result.model.missing} />
          </div>
          <div className={styles.page}>
            <h3>{result.model.heading}</h3>
            <p data-body="">{result.model.body}</p>
            {result.model.placeDate !== "" && <p data-place="">{result.model.placeDate}</p>}
            <p data-sign="">{result.model.signatureName}</p>
            {result.model.identifiers !== "" && <p data-id="">{result.model.identifiers}</p>}
          </div>
        </section>
      )}
    </Desk>
  );
}

const numberFormat = new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 2 });

function CounterTool() {
  const [text, setText] = useState("");
  const m = countText(text);
  const rows: [string, number][] = [
    [t.counter.cards, m.kartice], [t.counter.words, m.words], [t.counter.chars, m.charsWithSpaces], [t.counter.charsNoSpaces, m.charsWithoutSpaces],
    [t.counter.pages, m.pages], [t.counter.sentences, m.sentences], [t.counter.paragraphs, m.paragraphs], [t.counter.reading, m.readingMinutes],
  ];
  return (
    <Desk title={t.counter.heading}
      form={<TextArea label={t.counter.input} name="counter" value={text} rows={14} hint={t.counter.hint} onChange={(e) => setText(e.target.value)} />}>
      <div className={styles.sheet}>
        <table className={styles.count}>
          <caption>{t.counter.table}</caption>
          <tbody>{rows.map(([name, value]) => <tr key={name}><th scope="row">{name}</th><td>{numberFormat.format(value)}</td></tr>)}</tbody>
        </table>
      </div>
    </Desk>
  );
}

/** WEB-LEKTA-ALATI: Lekta's tools of the reading, computed in the browser by Lekta's own logic. */
export default function AlatiPage({ title = t.title, sourcesHref, reportHref, repairHref, historyHref }: { title?: string; sourcesHref?: string; reportHref?: string; repairHref?: string; historyHref?: string }) {
  const entries = ([
    ["report", reportHref, izvjestajMessages.toolsLink], ["repair", repairHref, popravakMessages.toolsLink],
    ["sources", sourcesHref, izvoriMessages.toolsLink], ["history", historyHref, povijestMessages.toolsLink],
  ] satisfies [ToolKind & keyof typeof t.entries, string | undefined, string][]).filter((entry) => entry[1] !== undefined);
  return (
    <LookPage title={title} sub={t.lead}>
      {entries.length === 0 ? null : (
        <nav className={styles.entries} aria-label={t.entriesLabel}>
          {entries.map(([kind, href, name]) => (
            <a key={kind} href={href}><span><strong>{name}</strong><small>{t.entries[kind]}</small></span>{ICONS.arrow}</a>
          ))}
        </nav>
      )}
      <section className={styles.tools} data-not-kept aria-label={t.writingHeading}>
        <PanelTabs label={t.tabsLabel} tabs={[
          { id: "citation", label: t.tabs.citation, content: <CitationTool /> },
          { id: "bibliography", label: t.tabs.bibliography, content: <BibliographyTool /> },
          { id: "titlePage", label: t.tabs.titlePage, content: <TitlePageTool /> },
          { id: "statement", label: t.tabs.statement, content: <StatementTool /> },
          { id: "counter", label: t.tabs.counter, content: <CounterTool /> },
        ]} />
        <p className={styles.private}>{t.privacy}</p>
      </section>
    </LookPage>
  );
}
