"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { downloadBlob } from "@/components/editor/EarlierDraft";
import { OglEntry, OglInfoBox, OglNote } from "@/components/editor/ogl-dialog/parts";
import { downloadSavedDocx } from "@/components/editor/print-export/docx-download/DocxDownload";
import { blockText, commentBlocks, type LiveTextDocument } from "@/components/teacher/comment-place";
import { exportMessages } from "../work/review/export-messages.hr";
import type { Grade } from "../work/review/model";
import { readGrade } from "../work/review/read";
import { isSubmitted, type Facts } from "./model";
import s from "./mentor-export.module.css";

type Props = {
  documentId: string;
  facts: Facts;
  title?: string;
  reviewDocument?: LiveTextDocument | null;
  edition: number | "live" | null;
};

// Keep practice checks, pending downloads and the manual copy field scoped to one work and edition.
export default function MentorExport(props: Props) {
  const { facts, edition, documentId, reviewDocument } = props;
  const valid = edition === "live" ? facts.state === "nije_predano" && !facts.receipt
    : edition !== null && Number.isSafeInteger(edition) && edition > 0 && isSubmitted(facts) && facts.receipt?.version === edition;
  if (facts.withheld && isSubmitted(facts)) return <p role="status">Izvoz je dostupan kad se prikažu imena studenata.</p>;
  if (edition === null || !valid || !documentId || !facts.assignmentId || !reviewDocument)
    return <p role="status">Izvoz je dostupan nakon potvrde prikazane verzije rada.</p>;
  return <ExportActions key={JSON.stringify([documentId, facts.assignmentId, edition, facts.receipt?.submittedAt])}
    {...props} reviewDocument={reviewDocument} edition={edition} />;
}

function ExportActions({ documentId, facts, title, reviewDocument, edition }: Props & {
  reviewDocument: LiveTextDocument; edition: number | "live";
}) {
  const [grade, setGrade] = useState<Grade | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [manual, setManual] = useState<LiveTextDocument | null>(null);
  const copyField = useRef<HTMLTextAreaElement>(null);
  const printFrame = useRef<HTMLIFrameElement>(null);
  const pending = useRef<AbortController | null>(null);
  const text = useMemo(() => commentBlocks(reviewDocument).map(blockText).join("\n\n"), [reviewDocument]);
  const name = edition === "live" ? "rad-nacrt" : `rad-V${edition}`;
  useLayoutEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    let current = true;
    void readGrade(facts.assignmentId).then(result => { if (current) setGrade(result); });
    return () => { current = false; };
  }, [facts.assignmentId, attempt]);
  useLayoutEffect(() => {
    if (manual === reviewDocument) {
      copyField.current?.focus();
      copyField.current?.select();
    }
  }, [manual, reviewDocument]);

  if (grade === null) return <p role="status">Provjeravam dostupnost izvoza…</p>;
  if (grade === "practice") return <p role="status">{exportMessages.practice}</p>;
  if (grade !== "eligible") return <div data-editor-look="">
    <OglEntry icon="History" title="Pokušaj ponovno" small="Dostupnost izvoza nije potvrđena."
      onClick={() => { setGrade(null); setAttempt(n => n + 1); }} />
  </div>;

  async function word() {
    if (pending.current || !facts.receipt || edition === "live") return;
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setNotice("");
    try {
      const result = await downloadSavedDocx({
        documentId, versionId: String(edition), savedAt: facts.receipt.submittedAt, title: name,
      }, controller.signal);
      if (!controller.signal.aborted) setNotice(result.ok ? "Word dokument je preuzet." : "Ovu verziju nije moguće preuzeti.");
    } catch {
      if (!controller.signal.aborted) setNotice("Preuzimanje nije uspjelo. Pokušajte ponovno.");
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setManual(null);
      setNotice("Tekst je kopiran.");
    } catch {
      setNotice("");
      setManual(reviewDocument);
    }
  }

  // Never print the application window. It also contains private comments, the plan and grading controls.
  function print() {
    const target = printFrame.current?.contentWindow;
    try {
      if (!target) throw new Error();
      const page = target.document;
      page.documentElement.lang = "hr";
      page.title = name;
      page.body.style.whiteSpace = "pre-wrap";
      page.body.style.overflowWrap = "anywhere";
      page.body.textContent = text;
      target.print();
      setNotice("");
    } catch {
      setNotice("Ispis nije dostupan u ovom pregledniku.");
    }
  }

  const empty = !text.trim();
  return <div data-editor-look="" className={s.actions}>
    <OglInfoBox title={title || "Rad"}>{edition === "live" ? "Trenutačni nacrt" : `Predana verzija V${edition}`}</OglInfoBox>
    {edition !== "live" && <OglEntry icon="FileDown" title="Word dokument" disabled={busy} onClick={word}
      small={busy ? "Pripremam dokument…" : "DOCX, naslovi, slike, tablice i fusnote"} />}
    <OglEntry icon="Printer" title="Ispis i PDF" disabled={empty} onClick={print}
      small="Spremite tekst kao PDF u prozoru za ispis. Isključite zaglavlja i podnožja preglednika." />
    <OglEntry icon="FileText" title="Običan tekst" small="TXT" disabled={empty} onClick={() => {
      try {
        downloadBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), name + ".txt");
        setNotice("Tekst je preuzet.");
      } catch { setNotice("Preuzimanje nije uspjelo. Pokušajte ponovno."); }
    }} />
    <OglEntry icon="Copy" title="Kopiraj tekst" disabled={empty} onClick={copy} />
    {manual === reviewDocument && <label>Označite i kopirajte tekst rada.
      <textarea ref={copyField} readOnly value={text} onFocus={event => event.currentTarget.select()} />
    </label>}
    <p role="status">{empty ? "Nema teksta za ispis ili kopiranje." : notice}</p>
    <OglNote>Ispis, TXT i kopiranje uključuju samo tekst odlomaka i naslova. Komentari i privatne bilješke ostaju izvan dokumenta.</OglNote>
    <iframe ref={printFrame} title="Tekst za ispis" aria-hidden="true" tabIndex={-1} />
  </div>;
}
