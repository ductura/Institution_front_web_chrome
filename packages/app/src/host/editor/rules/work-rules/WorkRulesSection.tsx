"use client";

// FAK-3: the head of "Zahtjevi rada" for a real work: the faculty and the kind of work, why these rules hold, what is
// offered, and the student's choice. Rows, no cards.
import { useState, type ReactNode } from "react";

import { OglButton, OglField, OglFoot, OglIcon, oglStyles } from "../../../../../../../src/components/editor/ogl-modal/OglModal";
import { OglGlyph } from "../../ogl-naredbe-b/OglRow";
import { Muted } from "../RuleRows";
import styles from "../Rules.module.css";
import { workRulesHr as t } from "./messages.hr";
import { PROFILE_NAMES, searchFaculties, type ProfileName } from "./names";
import type { InForce, RulesMode, WorkRules } from "./port";

export type Choose = (mode: RulesMode, profileId: string | null) => void;

function ProfileRow({ name, id, chosen, disabled, onClick }: { name: ProfileName | undefined; id: string; chosen: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`${oglStyles.entry} ${chosen ? styles.chosen : ""}`} aria-pressed={chosen} disabled={disabled} onClick={onClick}>
      <span><b>{name?.kind ?? id}</b>{name?.study ? <small>{name.study}</small> : null}</span>
      {chosen ? <OglIcon name="Check" /> : null}
    </button>
  );
}

export function WorkRulesSection({ notice, rules, inForce, locked, busy, onChoose, onOther }: {
  /** Says that the rules did not come. It stands right under the faculty, in place of the words that the rules are set. */
  notice: ReactNode;
  rules: WorkRules; inForce: InForce; locked: boolean; busy: boolean; onChoose: Choose; onOther: () => void;
}) {
  const name = inForce.profileId ? PROFILE_NAMES.get(inForce.profileId) : undefined;
  const choosable = !locked && rules.mayChoose;
  // One profile that already holds is not an offer.
  const offered = inForce.offered.filter((id) => id !== inForce.profileId || inForce.offered.length > 1);
  return (
    <section aria-label={t.title} data-work-rules={inForce.reason ?? inForce.source}>
      {inForce.profileId && !name && notice ? null : <div className={styles.intro}>
        <OglGlyph name="Landmark" size={25} />
        <div>
          <b>{inForce.profileId ? name?.faculty ?? inForce.profileId : t.general}</b>
          {name ? <small className={styles.small}>{name.study ? `${name.kind}, ${name.study}` : name.kind}</small> : null}
        </div>
      </div>}
      {notice}
      {inForce.source === "none" ? <p>{t.reason[inForce.reason]}</p> : notice ? null : <p>{t.source[inForce.source]}</p>}
      {inForce.source !== "none" && !notice ? (
        <div className={`${styles.status} ${inForce.confirmed ? styles.good : ""}`}>
          <OglIcon name={inForce.confirmed ? "Check" : "Info"} size={15} /><span>{inForce.confirmed ? t.confirmed : t.partly}</span>
        </div>
      ) : null}
      {rules.submittedWithoutRules ? <Muted>{t.submittedWithoutRules}</Muted> : null}
      {!rules.mayChoose ? <p>{t.team}</p> : null}
      {choosable && offered.length > 0 ? (
        <>
          <h3>{inForce.reason === "offered" ? t.offered : t.own}</h3>
          {offered.map((id) => <ProfileRow key={id} id={id} name={PROFILE_NAMES.get(id)} chosen={id === inForce.profileId} disabled={busy} onClick={() => onChoose("other", id)} />)}
        </>
      ) : null}
      {choosable ? (
        <OglFoot>
          {rules.mode !== "unit" ? <OglButton kind="soft" disabled={busy} onClick={() => onChoose("unit", null)}>{t.back}</OglButton> : null}
          {inForce.profileId ? <OglButton kind="quiet" disabled={busy} onClick={() => onChoose("free", null)}>{t.free}</OglButton> : null}
          <OglButton kind="quiet" disabled={busy} onClick={onOther}>{t.other}</OglButton>
        </OglFoot>
      ) : null}
    </section>
  );
}

/** The rules of any faculty in Croatia that Lekta holds, by the name of the faculty. */
export function OtherFaculty({ chosen, busy, onChoose, onBack }: { chosen: string | null; busy: boolean; onChoose: Choose; onBack: () => void }) {
  const [query, setQuery] = useState("");
  const found = searchFaculties(query);
  return (
    <div data-other-faculty="">
      <OglField name={t.search}><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} /></OglField>
      {query.trim() === "" ? <Muted>{t.searchHint}</Muted> : found.length === 0 ? <p role="status">{t.none}</p> : null}
      {found.map((unit) => (
        <section key={unit.unitId} aria-label={unit.faculty}>
          <h3>{unit.faculty}</h3>
          {unit.profiles.map((p) => <ProfileRow key={p.id} id={p.id} name={p} chosen={p.id === chosen} disabled={busy} onClick={() => onChoose("other", p.id)} />)}
        </section>
      ))}
      <OglFoot><OglButton kind="soft" onClick={onBack}>{t.done}</OglButton></OglFoot>
    </div>
  );
}
