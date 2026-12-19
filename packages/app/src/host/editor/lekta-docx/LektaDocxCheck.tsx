"use client";

// LEKTA-D0 (DAN-1625): the "Provjeri rad" card under Provjere. Lekta's findings on the saved .docx, next to the
// paragraphs Lekta named, the rest for the whole work. Lekta itself loads on the first click.
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@ductura/ui";
import type { useLocalEditor } from "@/components/editor/LocalDocument";
import { Empty, InnerTitle, Note } from "@/components/editor/panels/parts";
import { latestExportVersion } from "@/components/editor/print-export/docx-download/WorkPrintExport";
import { requestWorkDocx } from "../../../../../../src/client/work-export";
import { readFormatRules } from "../format-check/format-rules-port";
import { lektaDocxHr as t } from "./messages.hr";
import { placesOf, type Block, type DocxParagraph, type Finding } from "./model";
import { checkWork, type Outcome, type Steps } from "./run";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

export const STEPS: Steps = {
  latest: async (documentId) => {
    const v = await latestExportVersion(documentId, "");
    return v && typeof v === "object" ? { versionId: v.versionId, savedAt: v.savedAt } : v;
  },
  docx: requestWorkDocx,
  rules: (assignmentId) => readFormatRules(assignmentId),
  lekta: async () => (await import("../../lekta/izvjestaj/model")).LEKTA,
};

const SHOWN_PLACES = 5;
const fill = (s: string, values: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(values[k] ?? ""));
const dateHr = new Intl.DateTimeFormat("hr-HR", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Zagreb" });
const when = (iso: string) => (Number.isFinite(Date.parse(iso)) ? dateHr.format(new Date(iso)) : iso);
const excerpt = (text: string) => { const s = text.replace(/\s+/gu, " ").trim(); return s.length > 48 ? `${s.slice(0, 47)}…` : s; };

function blocksOf(editor: Editor): Block[] {
  const blocks: Block[] = [];
  editor.state.doc.forEach((node, offset) => { blocks.push({ pos: offset, text: node.textContent }); });
  return blocks;
}

function FindingItem({ finding, places, onJump }: { finding: Finding; places: { pos: number; text: string }[]; onJump: (pos: number) => void }) {
  return <li data-lekta-finding={finding.severity}>
    <b>{t.severities[finding.severity]}: {finding.issue.title}</b>
    {finding.issue.detail ? <p>{finding.issue.detail}</p> : null}
    {places.slice(0, SHOWN_PLACES).map((p) => <Button key={p.pos} tone="quiet" onClick={() => onJump(p.pos)}>{fill(t.goTo, { text: excerpt(p.text) })}</Button>)}
    {places.length > SHOWN_PLACES ? <small>{fill(t.more, { count: places.length - SHOWN_PLACES })}</small> : null}
  </li>;
}

function Findings({ editor, findings, paragraphs, onJump }: { editor: Editor; findings: Finding[]; paragraphs: DocxParagraph[]; onJump: (pos: number) => void }) {
  const placed = useMemo(() => {
    const where = placesOf(paragraphs, blocksOf(editor));
    const text = new Map(paragraphs.map((p) => [p.index, p.text]));
    return findings.map((f) => ({ finding: f, places: f.paragraphs.flatMap((i) => (where.has(i) ? [{ pos: where.get(i)!, text: text.get(i) ?? "" }] : [])) }));
  }, [editor, findings, paragraphs]);
  if (findings.length === 0) return <Empty>{t.none}</Empty>;
  const near = placed.filter((p) => p.places.length > 0);
  const whole = placed.filter((p) => p.places.length === 0);
  return <>
    {near.length > 0 && <><InnerTitle>{t.byParagraph}</InnerTitle><ul>{near.map((p, i) => <FindingItem key={i} finding={p.finding} places={p.places} onJump={onJump} />)}</ul></>}
    {whole.length > 0 && <><InnerTitle>{t.wholeWork}</InnerTitle><ul>{whole.map((p, i) => <FindingItem key={i} finding={p.finding} places={[]} onJump={onJump} />)}</ul></>}
  </>;
}

export function LektaDocxCheck({ editor, documentId, assignmentId, onJump, steps = STEPS }: {
  editor: Editor;
  documentId: string;
  assignmentId?: string | undefined;
  onJump: (pos: number) => void;
  steps?: Steps;
}) {
  const [running, setRunning] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => { active.current?.abort(); active.current = null; }, []);

  async function run() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setRunning(t.running);
    try {
      const result = await checkWork({ documentId, assignmentId }, steps, controller.signal,
        (percent, text) => setRunning(fill(t.progress, { text, percent: Math.round(percent) })));
      if (!controller.signal.aborted && result) setOutcome(result);
    } catch {
      if (!controller.signal.aborted) setOutcome({ kind: "unavailable" });
    } finally {
      if (active.current === controller) { active.current = null; setRunning(null); }
    }
  }

  return <section aria-label={t.title} data-lekta-docx="">
    <h3>{t.title}</h3>
    <p>{t.intro}</p>
    <Button tone="primary" disabled={running !== null} onClick={() => { void run(); }}>{outcome?.kind === "done" ? t.again : t.run}</Button>
    <p role="status">{running ?? ""}</p>
    {outcome && outcome.kind !== "done" && <Note>{t.outcome[outcome.kind]}</Note>}
    {outcome?.kind === "done" && <>
      <Note>{fill(t.checked, { date: when(outcome.savedAt), profile: outcome.profile })}</Note>
      <Findings editor={editor} findings={outcome.findings} paragraphs={outcome.paragraphs} onJump={onJump} />
    </>}
  </section>;
}
