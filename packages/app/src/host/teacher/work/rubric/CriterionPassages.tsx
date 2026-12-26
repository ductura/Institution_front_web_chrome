"use client";

// OC-50: from a criterion to the paragraphs it is judged by, and from each to how it came about in the replay.
import { Button, Checkbox, Dialog, TextField } from "@ductura/ui";
import { useContext, useEffect, useMemo, useRef, useState } from "react";

import { textBlocksOfDocument, type TextBlock } from "../../../shared/provenance/marked-text";
import { pinReplay, replayLink } from "../../../shared/replay-entry/entry";
import { MentorContent } from "../../n06/MentorTools";
import { criterionPassagesHr as t } from "./criterion-passages.messages.hr";
import { linkedOf, PASSAGES_MAX, readLinks, saveLinks, type LinksRead } from "./criterion-passages";
import type { Call } from "./port";
import css from "./CriterionPassages.module.css";

export type Passages = { read: LinksRead | null; blocks: readonly TextBlock[] | null; replace: (read: LinksRead) => void; reload: () => void };

/** Read once for all the criteria. The paragraphs are those of the work on screen. */
export function useCriterionPassages(call: Call, documentId: string): Passages {
  const [read, setRead] = useState<LinksRead | null>(null);
  const [round, setRound] = useState(0);
  const { doc } = useContext(MentorContent);
  const blocks = useMemo(() => textBlocksOfDocument(doc)?.filter((block) => block.text.trim() !== "") ?? null, [doc]);
  useEffect(() => {
    let live = true;
    setRead(null);
    void readLinks(call, documentId).then((next) => { if (live) setRead(next); });
    return () => { live = false; };
  }, [call, documentId, round]);
  return { read, blocks, reload: () => setRound((n) => n + 1), replace: setRead };
}

const brief = (text: string, max: number): string => {
  const points = [...text.trim()];
  return points.length <= max ? points.join("") : `${points.slice(0, max).join("").replace(/[\s.,;:!?]*\s\S*$/u, "")}…`;
};

export function CriterionPassages({ passages, criterionId, title, documentId, call, workHref, revision, onSessionEnd }: {
  passages: Passages; criterionId: string; title: string; documentId: string; call: Call; workHref: string;
  /** The submitted version on screen, so the replay opens the record of that version; null for a text still being written. */ revision: number | null; onSessionEnd?: (() => void) | undefined;
}) {
  const [open, setOpen] = useState(false);
  const { read, blocks } = passages;
  if (read?.kind !== "ready" || blocks === null) return null;
  const ids = read.links.get(criterionId);
  if (ids === undefined) return <p role="status">{t.otherVersion}</p>;
  const action = ids.length === 0 ? t.add : t.edit;
  return (
    <div className={css.passages} data-criterion-passages={criterionId}>
      {ids.length > 0 && <ul aria-label={t.label(title)}>{linkedOf(blocks, ids).map((p) => (
        <li key={p.id}>
          <span>{p.text === null ? t.gone : brief(p.text, 90)}</span>
          <a href={pinReplay(replayLink(`${workHref}/reprodukcija`, "work", { kind: "paragraph", id: p.id }), revision ?? undefined)} aria-label={t.replayOf(p.ordinal)}>{t.replay}</a>
        </li>
      ))}</ul>}
      <Button type="button" tone="secondary" aria-label={t.open(action, title)} onClick={() => setOpen(true)}>{action}</Button>
      {open && <Picker {...{ passages, read, blocks, ids, criterionId, title, documentId, call, onSessionEnd }} onClose={() => setOpen(false)} />}
    </div>
  );
}

function Picker({ passages, read, blocks, ids, criterionId, title, documentId, call, onSessionEnd, onClose }: {
  passages: Passages; read: Extract<LinksRead, { kind: "ready" }>; blocks: readonly TextBlock[]; ids: readonly string[]; criterionId: string; title: string; documentId: string; call: Call;
  onSessionEnd: (() => void) | undefined; onClose: () => void;
}) {
  const [from, setFrom] = useState(ids);
  const [chosen, setChosen] = useState(ids);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  const asked = query.trim().toLocaleLowerCase("hr");
  const shown = blocks.map((block, i) => ({ block, n: i + 1 })).filter(({ block }) => block.text.toLocaleLowerCase("hr").includes(asked));
  // Linked paragraphs that are not in the work on screen: always listed, whatever is searched for, so they can be taken off.
  const gone = [...new Set([...from, ...chosen])].filter((id) => !blocks.some((block) => block.id === id));
  const full = chosen.length >= PASSAGES_MAX;
  const choice = (id: string, label: string) => {
    const on = chosen.includes(id);
    return <Checkbox key={id} label={label} checked={on} disabled={busy || (full && !on)}
      onChange={() => setChosen((now) => (now.includes(id) ? now.filter((other) => other !== id) : [...now, id]))} />;
  };
  const save = async () => {
    setBusy(true);
    setError(undefined);
    const sent = await saveLinks(call, documentId, criterionId, read.rubricVersion, from, chosen);
    if (!live.current) return;
    setBusy(false);
    if (sent.kind === "otherVersion") {
      passages.replace(sent.read);
      onClose();
      return;
    }
    if (sent.kind === "saved") {
      passages.replace({ ...read, links: new Map(read.links).set(criterionId, sent.passages) });
      onClose();
      return;
    }
    if (sent.kind === "changed") {
      passages.replace({ ...read, links: sent.links });
      const now = sent.links.get(criterionId) ?? [];
      setFrom(now);
      setChosen(now);
    }
    setError(t.failed[sent.kind]);
    if (sent.kind === "signedOut") onSessionEnd?.();
  };
  return (
    <Dialog open title={t.label(title)} onClose={onClose} dismissible={!busy} {...(error === undefined ? {} : { error })}
      actions={<><Button type="button" tone="secondary" disabled={busy} onClick={onClose}>{t.cancel}</Button><Button type="button" busy={busy} onClick={() => void save()}>{t.save}</Button></>}>
      <p>{t.hint}</p>
      <TextField label={t.search} autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} />
      <p role="status">{shown.length === 0 ? t.none : t.chosen(chosen.length, PASSAGES_MAX)}</p>
      <div className={css.choices}>
        {gone.map((id, i) => choice(id, t.goneChoice(i + 1, gone.length)))}
        {shown.map(({ block, n }) => choice(block.id, `${n}. ${brief(block.text, 110)}`))}
      </div>
    </Dialog>
  );
}
