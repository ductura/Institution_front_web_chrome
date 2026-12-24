"use client";

// LEKTA-D0 (DAN-1625): the "Provjeri rad" card under Provjere. Lekta's findings on the saved .docx, next to the
// paragraphs Lekta named, the rest for the whole work. Lekta itself loads on the first click.
import { useEffect, useMemo, useRef, useState } from "react";
import type { useLocalEditor } from "@/components/editor/LocalDocument";
import { useLocalSaveRead } from "@/components/editor/LocalDocument";
import { OglButton, OglIcon, oglStyles } from "@/components/editor/ogl-modal/OglModal";
import { Empty, Note, QuietButton } from "@/components/editor/panels/parts";
import panel from "@/components/editor/panels/Panels.module.css";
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
    if (!v || typeof v !== "object") return v;
    return v.savedAt === null ? "unavailable" : { versionId: v.versionId, savedAt: v.savedAt };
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

const ICON = { error: "CircleAlert", warning: "TriangleAlert", info: "Info" } as const;

/**
 * One finding as the panels write an entry (`entry(a, ic, t, small)`): the glyph in the accent, `span > b + small`, and the
 * paragraphs to go to under it. The glyph says the severity; the title keeps the word for screen readers.
 */
function FindingItem({ finding, places, onJump }: { finding: Finding; places: { pos: number; text: string }[]; onJump: (pos: number) => void }) {
  return <div role="listitem" className={panel.entry}>
    <div className={panel.state} data-state="approved"><OglIcon name={ICON[finding.severity]} /></div>
    <span data-lekta-finding={finding.severity}>
      <b>{t.severities[finding.severity]}: {finding.issue.title}</b>
      {finding.issue.detail ? <small>{finding.issue.detail}</small> : null}
      {places.slice(0, SHOWN_PLACES).map((p) => <QuietButton key={p.pos} trailing="ChevronRight" onClick={() => onJump(p.pos)}>{fill(t.goTo, { text: excerpt(p.text) })}</QuietButton>)}
      {places.length > SHOWN_PLACES ? <small>{fill(t.more, { count: places.length - SHOWN_PLACES })}</small> : null}
    </span>
  </div>;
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
    {near.length > 0 && <><p className={panel.note}>{t.byParagraph}</p><div role="list">{near.map((p, i) => <FindingItem key={i} finding={p.finding} places={p.places} onJump={onJump} />)}</div></>}
    {whole.length > 0 && <><p className={panel.note}>{t.wholeWork}</p><div role="list">{whole.map((p, i) => <FindingItem key={i} finding={p.finding} places={[]} onJump={onJump} />)}</div></>}
  </>;
}

// The last result of each work stays while the editor is open: going to a paragraph closes the window this card is in.
const lastOutcome = new Map<string, Outcome>();

type Props = {
  editor: Editor;
  documentId: string;
  assignmentId?: string | undefined;
  onJump: (pos: number) => void;
  /** Whether the text on the sheet is on the server (the .docx is made from that); null when not known. */
  onServer?: boolean | null;
  steps?: Steps;
};

/** The card with the work's save state: the check reads what is on the server, so it waits for the text to get there. */
export function LektaDocxCheckLive(props: Omit<Props, "onServer">) {
  const { phase, state } = useLocalSaveRead();
  return <LektaDocxCheck {...props} onServer={phase === "ready" && state !== null ? state === "SYNCED" : null} />;
}

export function LektaDocxCheck({ editor, documentId, assignmentId, onJump, onServer = null, steps = STEPS }: Props) {
  const [running, setRunning] = useState<string | null>(null);
  const [outcome, setOutcomeState] = useState<Outcome | null>(() => lastOutcome.get(documentId) ?? null);
  const setOutcome = (next: Outcome) => { lastOutcome.set(documentId, next); setOutcomeState(next); };
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => { active.current?.abort(); active.current = null; }, []);

  async function run() {
    if (active.current) return;
    if (onServer === false) { setOutcome({ kind: "pending" }); return; }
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
    <div className={`${oglStyles.flex} ${oglStyles.between}`}>
      <h3>{t.title}</h3>
      <OglButton kind="primary" icon="Search" disabled={running !== null} onClick={() => { void run(); }}>{outcome?.kind === "done" ? t.again : t.run}</OglButton>
    </div>
    <Note>{t.intro}</Note>
    <div role="status">{running ? <Note>{running}</Note> : null}</div>
    {outcome && outcome.kind !== "done" && <Note>{t.outcome[outcome.kind]}</Note>}
    {outcome?.kind === "done" && <>
      <Note>{fill(t.checked, { date: when(outcome.savedAt), profile: outcome.profile })}</Note>
      <Findings editor={editor} findings={outcome.findings} paragraphs={outcome.paragraphs} onJump={onJump} />
    </>}
  </section>;
}
