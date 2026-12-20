"use client";

import { InlineChoice } from "../../shared/InlineChoice";
import styles from "./tools.module.css";
import { Button, Card, FieldGrid, Notice, PageFrame, PanelTabs, Select, TextArea, TextField } from "@ductura/ui";
import { useEffect, useState } from "react";

import { lookUpDoi, type DoiLookup } from "./data";
import { izvjestajMessages } from "../izvjestaj/messages.hr";
import { izvoriMessages } from "../izvori/messages.hr";
import { popravakMessages } from "../popravak/messages.hr";
import { povijestMessages } from "../povijest/messages.hr";
import { alatiMessages as t } from "./messages.hr";
import {
  CITATION_STYLES, LEVELS, SOURCE_TYPES, STATEMENT_KINDS, asKind, asLevel, asSort, asSourceType, asStyle, bibliographyText,
  composeCitation, composeStatement, composeTitlePage, countText, fieldsFor, fill, inputFromLookup, loadTemplates, templatesHeavyLoaded, templateUnits, tidyBibliography,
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
    <>
      <Button tone="secondary" onClick={copy}>{t.copy}</Button>
      <span role="status">{state === "done" ? t.copied : state === "failed" ? t.copyFailed : ""}</span>
    </>
  );
}

const LOOKUP_TEXT: Record<Exclude<DoiLookup["status"], "found">, string> = {
  not_found: t.citation.lookupNotFound, invalid: t.citation.lookupInvalid, limited: t.citation.lookupLimited,
  unavailable: t.citation.lookupUnavailable, offline: t.citation.lookupOffline,
};

function CitationTool() {
  const [type, setType] = useState<CitationInput["type"]>("knjiga");
  const [style, setStyle] = useState<OfferedStyle>("autor-godina");
  const [values, setValues] = useState<CitationInput>({ type: "knjiga" });
  const [doi, setDoi] = useState("");
  const [lookup, setLookup] = useState<"idle" | "busy" | DoiLookup["status"]>("idle");
  const set = (key: keyof CitationInput, value: string) => setValues((v) => ({ ...v, [key]: value }));
  const result = composeCitation({ ...values, type }, style);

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
    <Card level={2} title={t.citation.heading}>
      <FieldGrid>
        <Select label={t.citation.style} name="style" value={style} onChange={(e) => setStyle(asStyle(e.target.value))}
          options={CITATION_STYLES.map((s) => ({ value: s, label: t.citation.styles[s] }))} />
        <Select label={t.citation.sourceType} name="type" value={type} onChange={(e) => setType(asSourceType(e.target.value))}
          options={SOURCE_TYPES.map((s) => ({ value: s, label: t.citation.types[s] }))} />
      </FieldGrid>
      <FieldGrid>
        <TextField label={t.citation.lookupLabel} name="doi" value={doi} onChange={(e) => setDoi(e.target.value)} hint={t.citation.lookupHeading} />
        <Button tone="secondary" disabled={lookup === "busy" || doi.trim() === ""} onClick={search}>
          {lookup === "busy" ? t.citation.lookupBusy : t.citation.lookupAction}
        </Button>
      </FieldGrid>
      <p role="status">{lookup === "found" ? t.citation.lookupDone : lookup === "idle" || lookup === "busy" ? "" : LOOKUP_TEXT[lookup]}</p>
      <FieldGrid>
        {fieldsFor(type).map((key) => (
          <TextField
            key={key} label={t.citation.fields[key as keyof typeof t.citation.fields] ?? key} name={key}
            value={String(values[key] ?? "")} onChange={(e) => set(key, e.target.value)}
            {...(key === "authors" ? { hint: t.citation.authorsHint } : {})}
          />
        ))}
      </FieldGrid>
      {result === null ? <p role="note">{t.citation.empty}</p> : (
        <Card level={3} title={t.citation.result}>
          <p>{result.citation}</p>
          {result.inText !== "" && <p>{t.citation.inText}: {result.inText}</p>}
          {result.missing.length > 0 && <Notice>{fill(t.missingHint, { fields: result.missing.join(", ") })}</Notice>}
          <CopyButton text={result.citation} />
        </Card>
      )}
    </Card>
  );
}

function BibliographyTool() {
  const [raw, setRaw] = useState("");
  const [sort, setSort] = useState<BibSortMode>("alphabetical");
  const result = tidyBibliography(raw, sort);
  return (
    <Card level={2} title={t.bibliography.heading}>
      <TextArea label={t.bibliography.input} name="bibliography" value={raw} rows={8} onChange={(e) => setRaw(e.target.value)} />
      <InlineChoice<string> label={t.bibliography.sort} value={sort} onChange={value => setSort(asSort(value))}
        options={[{ value: "alphabetical", label: t.bibliography.sorts.alphabetical }, { value: "appearance", label: t.bibliography.sorts.appearance }]} />
      {result === null ? <p role="note">{t.bibliography.empty}</p> : (
        <Card level={3} title={t.bibliography.result}>
          <p role="status">{fill(t.bibliography.summary, { input: result.inputCount, kept: result.entries.length, removed: result.duplicatesRemoved, issues: result.withIssues })}</p>
          <ol>
            {result.entries.map((e, i) => (
              <li key={`${i}-${e.text}`}>{e.text}{e.issues.length > 0 && <small> ({e.issues.join("; ")})</small>}</li>
            ))}
          </ol>
          {result.removedDuplicates.length > 0 && (
            <>
              <h4>{t.bibliography.removedHeading}</h4>
              <ul>{result.removedDuplicates.map((d, i) => <li key={`${i}-${d.text}`}>{fill(t.bibliography.removedLine, { text: d.text, kept: d.mappedTo })}</li>)}</ul>
            </>
          )}
          <CopyButton text={bibliographyText(result)} />
        </Card>
      )}
    </Card>
  );
}

const UNITS = templateUnits();

function TitlePageTool() {
  const [unit, setUnit] = useState("");
  const [level, setLevel] = useState<Level>("seminar");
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
    <TextField key={key} label={f[key]} name={key} value={v[key] ?? ""} onChange={(e) => setV((x) => ({ ...x, [key]: e.target.value }))} />
  );
  return (
    <Card level={2} title={t.titlePage.heading}>
      <FieldGrid>
        <Select label={t.titlePage.unit} name="unit" value={unit} placeholder={t.titlePage.unitNone} onChange={(e) => setUnit(e.target.value)}
          options={UNITS.map((u) => ({ value: u.id, label: u.name }))} />
        <Select label={t.titlePage.level} name="level" value={level} onChange={(e) => setLevel(asLevel(e.target.value))}
          options={LEVELS.map((l) => ({ value: l, label: t.titlePage.levels[l] }))} />
      </FieldGrid>
      {templates === "failed" && <Notice>{t.titlePage.templatesFailed}</Notice>}
      {templates === "loading" && <p role="status">{t.titlePage.templatesLoading}</p>}
      <FieldGrid>{(Object.keys(f) as (keyof typeof f)[]).map(field)}</FieldGrid>
      {result === null ? <p role="note">{t.titlePage.empty}</p> : (
        <Card level={3} title={t.titlePage.preview}>
          <p role="note">
            {result.templateName !== null ? fill(t.titlePage.template, { name: result.templateName }) : t.titlePage.generic}
            {result.reused ? ` ${t.titlePage.reused}` : ""}
          </p>
          {result.model.lines.map((l, i) => <p key={`${i}-${l.role}`} data-role={l.role}>{l.text}</p>)}
          {result.model.missing.length > 0 && <Notice>{fill(t.missingHint, { fields: result.model.missing.join(", ") })}</Notice>}
          <p role="note">{t.selectHint}</p>
        </Card>
      )}
    </Card>
  );
}

function StatementTool() {
  const [kind, setKind] = useState<StatementHeading>("Izjava o izvornosti");
  const [v, setV] = useState<Record<string, string>>({ workType: "Seminarski rad" });
  const f = t.statement.fields;
  const result = composeStatement({ heading: kind, author: v.author, workType: v.workType, title: v.title, place: v.place, date: v.date, jmbag: v.jmbag });
  return (
    <Card level={2} title={t.statement.heading}>
      <Select label={t.statement.kind} name="kind" value={kind} onChange={(e) => setKind(asKind(e.target.value))}
        options={STATEMENT_KINDS.map((k) => ({ value: k, label: t.statement.kinds[k] }))} />
      <FieldGrid>
        {(Object.keys(f) as (keyof typeof f)[]).map((key) => (
          <TextField key={key} label={f[key]} name={key} value={v[key] ?? ""} onChange={(e) => setV((x) => ({ ...x, [key]: e.target.value }))} />
        ))}
      </FieldGrid>
      <Notice>{t.statement.note}</Notice>
      {result !== null && (
        <Card level={3} title={t.statement.preview}>
          <h4>{result.model.heading}</h4>
          <p>{result.model.body}</p>
          {result.model.placeDate !== "" && <p>{result.model.placeDate}</p>}
          <p>{result.model.signatureName}</p>
          {result.model.identifiers !== "" && <p>{result.model.identifiers}</p>}
          {result.model.missing.length > 0 && <Notice>{fill(t.missingHint, { fields: result.model.missing.join(", ") })}</Notice>}
          <p role="note">{t.selectHint}</p>
        </Card>
      )}
    </Card>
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
    <Card level={2} title={t.counter.heading}>
      <TextArea label={t.counter.input} name="counter" value={text} rows={10} hint={t.counter.hint} onChange={(e) => setText(e.target.value)} />
      <table>
        <caption>{t.counter.table}</caption>
        <tbody>{rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th><td>{numberFormat.format(value)}</td></tr>)}</tbody>
      </table>
    </Card>
  );
}

/** WEB-LEKTA-ALATI: Lekta's tools of the reading, computed in the browser by Lekta's own logic. */
export default function AlatiPage({ title = t.title, sourcesHref, reportHref, repairHref, historyHref }: { title?: string; sourcesHref?: string; reportHref?: string; repairHref?: string; historyHref?: string }) {
  return (
    <PageFrame title={title} lede={t.lead}>
      {reportHref ? <p><a href={reportHref}>{izvjestajMessages.toolsLink}</a></p> : null}
      {repairHref ? <p><a href={repairHref}>{popravakMessages.toolsLink}</a></p> : null}
      {sourcesHref ? <p><a href={sourcesHref}>{izvoriMessages.toolsLink}</a></p> : null}
      {historyHref ? <p><a href={historyHref}>{povijestMessages.toolsLink}</a></p> : null}
      <div className={styles.tools}>
        <PanelTabs label={t.tabsLabel} tabs={[
          { id: "citation", label: t.tabs.citation, content: <CitationTool /> },
          { id: "bibliography", label: t.tabs.bibliography, content: <BibliographyTool /> },
          { id: "titlePage", label: t.tabs.titlePage, content: <TitlePageTool /> },
          { id: "statement", label: t.tabs.statement, content: <StatementTool /> },
          { id: "counter", label: t.tabs.counter, content: <CounterTool /> },
        ]} />
      </div>
    </PageFrame>
  );
}
