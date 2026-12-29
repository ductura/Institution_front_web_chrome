"use client";
// COP-4.4 to COP-4.7 (#3688): student-only guidance card in the chapter
// panel. Mentor view never mounts this (ChapterHelp editable=false).
// No alarm colour, no grade, max 3 cards, why on every card.
import { useEffect, useMemo, useRef, useState } from "react";
import type { AssistChapter } from "../assist/blocks";
import { copilotInputFromEditor } from "./from-editor";
import { loadCopilotState, resetCopilotState, saveCopilotState, EMPTY_COPILOT_STATE, type CopilotLocalState } from "./copilot-store";
import { useCopilot } from "./use-copilot";
import { copilotHr as t } from "./messages.hr";
import { copyTextOf, jumpTarget, verifySourceUrl } from "./actions";
import type { MethodologyId, PilotDisciplineId, ScientificAreaId, Suggestion } from "./types";
import styles from "./Copilot.module.css";

const AREAS: ScientificAreaId[] = ["prirodne", "tehnicke", "biomedicina", "biotehnicke", "drustvene", "humanisticke", "umjetnicko", "interdisciplinarno"];
const DISCIPLINES: { id: PilotDisciplineId; area: ScientificAreaId }[] = [
  { id: "economics", area: "drustvene" }, { id: "law", area: "drustvene" }, { id: "psychology", area: "drustvene" },
  { id: "mechanical", area: "tehnicke" }, { id: "history", area: "humanisticke" }, { id: "computing", area: "tehnicke" },
];
const METHODOLOGIES: MethodologyId[] = ["unknown", "literature_review", "survey_quantitative", "qualitative_interview", "case_study", "legal_analysis", "engineering_design", "software_artifact"];

export interface CopilotPanelProps {
  readonly workId: string;
  readonly title: string;
  readonly thesis?: string;
  readonly chapters: readonly AssistChapter[];
  readonly chapterId: string;
  readonly onJump: (id: string) => void;
}

export function CopilotPanel(props: CopilotPanelProps) {
  const [local, setLocal] = useState<CopilotLocalState>(EMPTY_COPILOT_STATE);
  const [loaded, setLoaded] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [picker, setPicker] = useState(false);
  const [whyOpen, setWhyOpen] = useState<string | null>(null);
  const [detail, setDetail] = useState<"checklist" | "structure" | null>(null);
  const [copied, setCopied] = useState(false);
  const pickerButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let alive = true;
    void loadCopilotState(props.workId).then((s) => { if (alive) { setLocal(s); setLoaded(true); } });
    return () => { alive = false; };
  }, [props.workId]);
  const input = useMemo(() => copilotInputFromEditor({
    title: props.title, thesis: props.thesis, chapters: props.chapters, currentChapterId: props.chapterId,
  }), [props.title, props.thesis, props.chapters, props.chapterId]);
  const state = useCopilot({ input, override: local.override, mutedRuleIds: local.mutedRuleIds, enabled: loaded && local.enabled });
  const keep = (next: CopilotLocalState) => { setLocal(next); void saveCopilotState(props.workId, next); };

  if (!loaded) return null;
  if (!local.enabled) {
    return (
      <section data-copilot="" className={styles.panel}>
        <button type="button" className={styles.quiet} onClick={() => keep({ ...local, enabled: true })}>{t.enable}</button>
      </section>
    );
  }
  if (state.status !== "ready") return null;
  const out = state.output;
  const all = out.allSuggestions ?? out.suggestions;
  const visible = showAll ? all : out.suggestions;
  const areaLabel = out.activeArea ? (t.area[out.activeArea] ?? out.activeArea) : t.area.general;
  const disciplineLabel = out.activeDisciplines.map((d) => t.discipline[d] ?? d).join(", ");
  const manual = out.detectionStatus === "manual";
  const closePicker = () => { setPicker(false); pickerButton.current?.focus(); };
  const pick = (area: ScientificAreaId, discipline?: PilotDisciplineId) => {
    keep({ ...local, override: { ...local.override, area, discipline, lockedByStudent: true } });
    closePicker();
  };
  const mute = (ruleId: string) => keep({ ...local, mutedRuleIds: [...new Set([...local.mutedRuleIds, ruleId])] });
  const restore = (ruleId: string) => keep({ ...local, mutedRuleIds: local.mutedRuleIds.filter((r) => r !== ruleId) });

  return (
    <section data-copilot="" className={styles.panel} aria-label={t.title}>
      <div className={styles.head}>
        <b>{t.title}</b>
        <span>{areaLabel}{disciplineLabel ? `, ${disciplineLabel}` : ""}{manual ? ` (${t.manual})` : ""}</span>
        <button ref={pickerButton} type="button" className={styles.quiet} aria-expanded={picker}
          onClick={() => (picker ? closePicker() : setPicker(true))}>{t.changeArea}</button>
      </div>
      {out.detectionStatus === "uncertain" && <p className={styles.note}>{t.uncertain}</p>}
      {out.detectionStatus === "interdisciplinary" && <p className={styles.note}>{t.interdisciplinary}</p>}
      {picker && (
        <div className={styles.picker} role="group" aria-label={t.chooseArea}
          onKeyDown={(e) => { if (e.key === "Escape") closePicker(); }}>
          {AREAS.map((area) => (
            <div key={area} className={styles.pickerRow}>
              <button type="button" className={styles.pick} onClick={() => pick(area)}>{t.area[area]}</button>
              {DISCIPLINES.filter((d) => d.area === area).map((d) => (
                <button key={d.id} type="button" className={styles.pick} onClick={() => pick(area, d.id)}>{t.discipline[d.id]}</button>
              ))}
            </div>
          ))}
          <label className={styles.note}>{t.methodologyLabel}
            <select value={local.override.methodology ?? "unknown"}
              onChange={(e) => keep({ ...local, override: { ...local.override, methodology: e.target.value as MethodologyId, lockedByStudent: true } })}>
              {METHODOLOGIES.map((m) => <option key={m} value={m}>{t.methodology[m]}</option>)}
            </select>
          </label>
          <button type="button" className={styles.quiet} onClick={closePicker}>{t.close}</button>
        </div>
      )}
      <ul className={styles.list}>
        {visible.map((s) => (
          <li key={`${s.ruleId}-${s.chapterId ?? ""}`} className={styles.card}>
            <b>{s.titleHr}</b>
            <p>{s.messageHr}</p>
            <div className={styles.actions}>
              {jumpTarget(s) && <button type="button" className={styles.quiet} onClick={() => props.onJump(jumpTarget(s)!)}>{t.jump}</button>}
              {s.action === "open_checklist" && <button type="button" className={styles.quiet} aria-expanded={detail === "checklist"} onClick={() => setDetail(detail === "checklist" ? null : "checklist")}>{t.checklist}</button>}
              {s.action === "show_structure_guide" && <button type="button" className={styles.quiet} aria-expanded={detail === "structure"} onClick={() => setDetail(detail === "structure" ? null : "structure")}>{t.structure}</button>}
              <a className={styles.quiet} href={verifySourceUrl(props.title)} target="_blank" rel="noreferrer">{t.verifySource}</a>
              <button type="button" className={styles.quiet} aria-expanded={whyOpen === s.ruleId}
                onClick={() => setWhyOpen(whyOpen === s.ruleId ? null : s.ruleId)}>{t.why}</button>
              <button type="button" className={styles.quiet} onClick={() => mute(s.ruleId)}>{t.mute}</button>
            </div>
            {whyOpen === s.ruleId && (
              <p className={styles.why}>{s.whyHr}<br />
                <small>{s.ruleId} {s.ruleVersion}, {s.packId} {s.packVersion}, {out.rulesetHash.slice(0, 8)}</small>
              </p>
            )}
          </li>
        ))}
      </ul>
      {detail && (
        <div className={styles.note}>
          <b>{detail === "checklist" ? t.checklist : t.structure}</b>
          <ul>{visible.filter((s) => s.action === (detail === "checklist" ? "open_checklist" : "show_structure_guide")).map((s) => <li key={s.ruleId}>{s.titleHr}: {s.messageHr}</li>)}</ul>
        </div>
      )}
      {all.length > 3 && (
        <button type="button" className={styles.quiet} aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
          {showAll ? t.showLess : t.showAll(all.length)}
        </button>
      )}
      {local.mutedRuleIds.length > 0 && (
        <details className={styles.note}>
          <summary>{t.muted(local.mutedRuleIds.length)}</summary>
          <ul>{local.mutedRuleIds.map((id) => (
            <li key={id}>{id} <button type="button" className={styles.quiet} onClick={() => restore(id)}>{t.restore}</button></li>
          ))}</ul>
        </details>
      )}
      <div className={styles.actions}>
        <button type="button" className={styles.quiet} onClick={() => {
          void navigator.clipboard?.writeText(copyTextOf(visible)).then(() => setCopied(true)).catch(() => undefined);
        }}>{t.copy}</button>
        <button type="button" className={styles.quiet} onClick={() => { void resetCopilotState(props.workId); setLocal(EMPTY_COPILOT_STATE); }}>{t.reset}</button>
        <button type="button" className={styles.quiet} onClick={() => keep({ ...local, enabled: false })}>{t.disable}</button>
      </div>
      {copied && <p role="status" className={styles.note}>{t.copied}</p>}
      <p className={styles.note}>{t.disclaimer}</p>
    </section>
  );
}
