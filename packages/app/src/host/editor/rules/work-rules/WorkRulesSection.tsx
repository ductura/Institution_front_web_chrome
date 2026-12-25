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
import type { InForce, RulesMode, SubmittedRules, WorkRules } from "./port";

export type Choose = (mode: RulesMode, profileId: string | null) => void;

function ProfileRow({ name, id, chosen, disabled, onClick }: { name: ProfileName | undefined; id: string; chosen: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`${oglStyles.entry} ${chosen ? styles.chosen : ""}`} aria-pressed={chosen} disabled={disabled} onClick={onClick}>
      <span><b>{name?.kind ?? id}</b>{name?.study ? <small>{name.study}</small> : null}</span>
      {chosen ? <OglIcon name="Check" /> : null}
    </button>
  );
}

type Shown = { readonly profileId: string | null; readonly text: string; readonly confirmed: boolean | null; readonly general: boolean };

const nowShown = (inForce: InForce, waits: boolean): Shown => inForce.source === "none"
  ? { profileId: null, text: t.reason[inForce.reason], confirmed: null, general: true }
  : { profileId: inForce.profileId, text: waits ? "" : t.source[inForce.source], confirmed: waits ? null : inForce.confirmed, general: false };

/** D-339: a submitted work shows what its submission recorded, never the rules of today in its place. */
function submittedShown({ source, reason }: SubmittedRules, recorded: string | null, waits: boolean): Shown {
  if (waits) return { profileId: null, text: "", confirmed: null, general: false };
  if (recorded) return { profileId: recorded, text: source && source !== "none" ? t.source[source] : "", confirmed: null, general: false };
  if (reason === "not_computed") return { profileId: null, text: t.submittedWithoutRules, confirmed: null, general: true };
  return source === null ? { profileId: null, text: t.submittedUnrecorded, confirmed: null, general: false }
    : { profileId: null, text: t.submittedGeneral, confirmed: null, general: true };
}

export function WorkRulesSection({ notice, recorded, rules, inForce, locked, busy, onChoose, onOther }: {
  /** Says that the rules did not come. It stands right under the faculty, in place of the words that the rules are set. */
  notice: ReactNode;
  /** The profile whose values the server sent: for a submitted work, the one its submission recorded. */
  recorded: string | null;
  rules: WorkRules; inForce: InForce; locked: boolean; busy: boolean; onChoose: Choose; onOther: () => void;
}) {
  const { submitted } = rules;
  const shown = submitted ? submittedShown(submitted, recorded, Boolean(notice)) : nowShown(inForce, Boolean(notice));
  const name = shown.profileId ? PROFILE_NAMES.get(shown.profileId) : undefined;
  const choosable = !locked && !submitted && rules.mayChoose;
  // One profile that already holds is not an offer.
  const offered = inForce.offered.filter((id) => id !== inForce.profileId || inForce.offered.length > 1);
  return (
    <section aria-label={t.title} data-work-rules={submitted ? "submitted" : inForce.reason ?? inForce.source}>
      {shown.general || name || (shown.profileId && !notice) ? <div className={styles.intro}>
        <OglGlyph name="Landmark" size={25} />
        <div>
          <b>{shown.profileId ? name?.faculty ?? shown.profileId : t.general}</b>
          {name ? <small className={styles.small}>{name.study ? `${name.kind}, ${name.study}` : name.kind}</small> : null}
        </div>
      </div> : null}
      {notice}
      {shown.text ? <p>{shown.text}</p> : null}
      {shown.confirmed !== null ? (
        <div className={`${styles.status} ${shown.confirmed ? styles.good : ""}`}>
          <OglIcon name={shown.confirmed ? "Check" : "Info"} size={15} /><span>{shown.confirmed ? t.confirmed : t.partly}</span>
        </div>
      ) : null}
      {!submitted && !rules.mayChoose ? <p>{t.team}</p> : null}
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
