"use client";

// The first view of "Zahtjevi rada", in the sample's order: faculty and work, formatting rows, scope and sources,
// the check of the live text, what is left to do, sources, and the two buttons that lead on.
// FAK-3: `work` is the head of a real work (its faculty, why its rules hold, the choice). With it nothing invented is
// shown: neither the sample profile nor its list.
import type { ReactNode } from "react";

import { requestDialog, useDialogOffered } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { requestOglView } from "../../../../../../src/components/editor/commands/ogl-view-request.ts";
import { OglButton, OglFoot, OglIcon } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import type { RulesRead } from "../format-check/format-rules-port";
import { OglGlyph } from "../ogl-naredbe-b/OglRow";
import type { RealRules } from "../rules-real/assignment-rules-read";
import { facultyViewOf, formatLinesOf, type FacultyView } from "./faculty-rules-model";
import { fill, rulesHr as t } from "./messages.hr";
import { unitById, type RuleProfile, type ToolKey } from "./profiles";
import { RequirementsCheck } from "./requirements-check/RequirementsCheck";
import { valueText } from "./rule-values";
import { More, Muted, Rows, TickRow, ValueRow } from "./RuleRows";
import type { RulesRole } from "./RulesHost";
import styles from "./Rules.module.css";
import { GROUP_ORDER, cardLine, kindText, toolsText, type RuleItem } from "./rules-model";

export function RulesView({ work = null, real, format, asked, realTools, profile, items, ticked, locked, role, readOnly, onTick, onChange, onLeave }: {
  work?: ReactNode; real: RealRules | null; format: RulesRead | null; asked: boolean; realTools: readonly ToolKey[] | null; profile: RuleProfile; items: readonly RuleItem[]; ticked: Readonly<Record<string, boolean>>;
  locked: boolean; role: RulesRole; readOnly: boolean; onTick: (key: string) => void; onChange: () => void; onLeave: () => void;
}) {
  const facultyView = facultyViewOf(format);
  const ready = facultyView?.kind === "ready" ? facultyView : null;
  const unit = unitById(profile.unitId);
  const done = items.filter((i) => i.state === "ok" || (i.state === "tick" && ticked[i.key]));
  const rest = items.filter((i) => !done.includes(i) && (!work || i.group === "duct"));
  const outline = useDialogOffered("oglViews"), page = useDialogOffered("pageFormat");
  const row = (i: RuleItem) => (i.state === "tick"
    ? <TickRow key={i.key} label={i.title} small={i.detail} checked={!!ticked[i.key]} disabled={locked} onChange={() => onTick(i.key)} />
    : <ValueRow key={i.key} label={i.title} small={i.detail} />);
  return (
    <div data-rules="">
      {work ?? <>
      <div className={styles.intro}>
        <OglGlyph name="Landmark" size={25} />
        <div><b>{unit?.name ?? profile.label}</b>{unit ? <small className={styles.small}>{t.areas[unit.area]}</small> : null}</div>
      </div>
      <p>{profile.label}, {kindText(profile)}</p>
      <div className={`${styles.status} ${profile.status === "verified" ? styles.good : ""}`}>
        <OglIcon name={profile.status === "verified" ? "Check" : "Info"} size={15} />
        <span>{t.list.status[profile.status]}{profile.verifiedAt ? `, ${fill(t.list.verifiedOn, { date: profile.verifiedAt })}` : ""}</span>
      </div>
      <Muted>{cardLine(items, ticked)}</Muted>
      <p className={styles.muted} data-lekta="">
        {t.lekta.title}: {real?.lektaProfileId ? `${t.lekta.assigned} ${real.lektaProfileId}` : real ? t.lekta.none : t.lekta.unavailable}.
        {" "}{real ? (ready ? t.real.profileNoteGiven : t.real.profileNote) : t.lekta.note}
      </p>
      {role === "collaborator" ? <p>{t.role.collaborator}</p> : readOnly ? <p>{t.list.readOnly}</p> : null}
      <OglButton kind="soft" disabled={locked} onClick={onChange}><OglGlyph name="Settings2" />{t.list.change}</OglButton>
      </>}
      {asked && !(work && facultyView?.kind === "unavailable") ? <FacultyRulesSection view={facultyView} /> : null}
      {asked && (real || ready) ? <ScopeSection real={real} format={format} tools={realTools} /> : null}
      {asked && ready ? <RequirementsCheck format={format} /> : null}
      {GROUP_ORDER.map((group) => {
        const shown = rest.filter((i) => i.group === group);
        if (shown.length === 0) return null;
        const g = t.list.groups[group];
        return (
          <section key={group} aria-label={g.title}>
            <h3>{g.title}</h3>
            {g.note ? <Muted>{g.note}</Muted> : null}
            <Rows>{shown.map(row)}</Rows>
          </section>
        );
      })}
      {!work && done.length > 0 ? <More summary={fill(t.list.doneGroup, { n: done.length })}><Rows>{done.map(row)}</Rows></More> : null}
      {ready || (!work && profile.sources.length > 0) ? (
        <More summary={t.lines.sources}>
          {ready ? <Muted>{fill(t.facultyRules.package, { profile: ready.profileId, version: ready.packageVersion })}</Muted> : null}
          {!work && profile.sources.length > 0 ? <Muted>{t.list.sourcesNote}</Muted> : null}
          {(work ? [] : profile.sources).map((s) => (
            <a key={s.u} className={styles.source} href={s.u} target="_blank" rel="noreferrer noopener">{s.t} <OglGlyph name="ExternalLink" size={14} /></a>
          ))}
        </More>
      ) : null}
      {outline || page ? (
        <OglFoot>
          {outline ? <OglButton kind="soft" onClick={() => { onLeave(); requestOglView("outline"); }}><OglGlyph name="ListTree" />{t.lines.structure}</OglButton> : null}
          {page ? <OglButton kind="primary" icon="FileText" onClick={() => { onLeave(); requestDialog("pageFormat"); }}>{t.lines.pageFormat}</OglButton> : null}
        </OglFoot>
      ) : null}
    </div>
  );
}

function ScopeSection({ real, format, tools }: { real: RealRules | null; format: RulesRead | null; tools: readonly ToolKey[] | null }) {
  const l = t.lines;
  const rules = format?.kind === "ready" ? format.rules : null;
  const range = real?.wordRange ?? (rules && (rules.wordMin !== null || rules.wordMax !== null) ? { min: rules.wordMin, max: rules.wordMax } : null);
  // A field no read gave is "nedostupno"; a field that was read and holds nothing is "nije zadano".
  const missing = rules ? l.notSet : l.unavailable;
  return (
    <section aria-label={l.scope} data-real-rules="">
      <h3>{l.scope}</h3>
      <Rows>
        <ValueRow label={l.words} value={range ? valueText(range, "word-count") : missing} />
        <ValueRow label={l.references} value={rules?.minSources ? valueText(rules.minSources, "reference-count") : missing} />
        <ValueRow label={l.parts} value={rules && rules.requiredSections.length > 0 ? rules.requiredSections.join(", ") : missing} />
        <ValueRow label={l.checks} value={real && real.enabledChecks !== null ? String(real.enabledChecks) : l.unavailable} />
        <ValueRow label={l.tools} value={tools ? toolsText(tools) : l.unavailable} />
      </Rows>
    </section>
  );
}

function FacultyRulesSection({ view }: { view: FacultyView | null }) {
  const f = t.facultyRules;
  if (view === null) return <p data-faculty-rules="loading" role="status">{f.loading}</p>;
  if (view.kind === "unavailable") return <p data-faculty-rules="unavailable">{f.title}: {f.unavailable} {f.unavailableNote}</p>;
  const { lines, verified, recommended } = formatLinesOf(view);
  const small = { verified: t.lines.confirmed, unverified: t.lines.checkIt, none: "" };
  const own = (r: (typeof verified)[number]) => (
    <ValueRow key={r.ruleId} label={r.label} small={f.tag[r.status]} value={valueText(r.value, r.ruleId)} data-rule-status={r.status} />
  );
  return (
    <section aria-label={f.title} data-faculty-rules="ready">
      <h3>{t.lines.format}</h3>
      <Rows>
        {lines.map((line) => (
          <ValueRow key={line.check} label={line.label} small={small[line.status]} value={line.value ?? t.lines.notSet}
            data-rule-line={line.check} data-rule-status={line.status} />
        ))}
      </Rows>
      {view.verified.length === 0 && view.recommended.length === 0 ? <Muted>{f.none}</Muted> : null}
      {verified.length > 0 ? <More summary={fill(f.verified, { n: verified.length })}><Rows>{verified.map(own)}</Rows></More> : null}
      {recommended.length > 0 ? (
        <section aria-label={fill(f.recommended, { n: recommended.length })} data-recommended="">
          <h3>{fill(f.recommended, { n: recommended.length })}</h3>
          <Muted>{f.recommendedNote}</Muted>
          <Rows>{recommended.map(own)}</Rows>
        </section>
      ) : null}
    </section>
  );
}
