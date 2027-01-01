"use client";

// R-152: the record of what is not shown in a procedure. For one legal hold: its withheld items by kind, date and basis,
// and a form for one more while the hold stands. No field takes text, so nothing of a work can be typed here.
import { Button, Notice, Select, TextField, formatHrDate } from "@ductura/ui";
import { useState, type FormEvent } from "react";

import { fetchWithheldItems, recordWithheldItem, type WithheldBasis, type WithheldItem, type WithheldItemType } from "@/client/withheld-items";

import { useRegion } from "../../settings/region/use-region";
import { ActionResult } from "../../shared/actions/ActionResult";
import { useActionList } from "../../shared/actions/action-list";
import type { Refusal } from "../../shared/actions/write-outcome";
import { todayZagreb } from "../../teacher/work-milestones/model";
import { retentionMessages } from "./messages.hr";
import styles from "./WithheldItems.module.css";

const t = retentionMessages.withheld;
const FIRST_DATE = "2000-01-01";
const TYPES = Object.entries(t.types).map(([value, label]) => ({ value, label }));
const BASES = Object.entries(t.bases).map(([value, label]) => ({ value, label }));

export type HoldChoice = { readonly id: string; readonly caseReference: string; readonly subject: string; readonly released: boolean };
type Draft = { itemType: WithheldItemType | ""; itemDate: string; basis: WithheldBasis | "" };
const EMPTY: Draft = { itemType: "", itemDate: "", basis: "" };
const refused = ({ status }: Refusal) => (status === 409 ? t.refusedReleased : undefined);

function problemsOf(draft: Draft): Partial<Record<keyof Draft, string>> {
  return {
    ...(draft.itemType === "" ? { itemType: t.typeMissing } : {}),
    ...(draft.itemDate === "" ? { itemDate: t.dateMissing } : draft.itemDate < FIRST_DATE || draft.itemDate > todayZagreb() ? { itemDate: t.dateRange } : {}),
    ...(draft.basis === "" ? { basis: t.basisMissing } : {}),
  };
}

function Items({ items }: { items: readonly WithheldItem[] }) {
  const region = useRegion("hr");
  if (items.length === 0) return <p className={styles.meta}>{t.empty}</p>;
  return (
    <ul className={styles.list} aria-label={t.list}>
      {items.map((item) => (
        <li key={item.id}>
          <p className={styles.kind}>{t.types[item.itemType]}</p>
          <p className={styles.meta}>{t.dated(formatHrDate(item.itemDate))}</p>
          <p className={styles.meta}>{t.basisOf(t.bases[item.basis])}</p>
          <p className={styles.meta}>{t.recorded(region.dateTime(item.recordedAt))}</p>
        </li>
      ))}
    </ul>
  );
}

/** One hold's items; the parent gives it the hold's id as `key`, so nothing of another hold stays. */
function HoldItems({ hold, onHoldChanged }: { hold: HoldChoice; onHoldChanged: () => Promise<void> }) {
  const actions = useActionList(() => fetchWithheldItems(hold.id));
  const { list, busy } = actions;
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [problems, setProblems] = useState<Partial<Record<keyof Draft, string>>>({});
  const set = (key: keyof Draft) => (event: { currentTarget: { value: string } }) => {
    const value = event.currentTarget.value;
    setDraft((d) => ({ ...d, [key]: value }));
    setProblems((p) => ({ ...p, [key]: undefined }));
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || list.kind !== "ok") return;
    const found = problemsOf(draft);
    setProblems(found);
    const { itemType, itemDate, basis } = draft;
    if (itemType === "" || basis === "" || Object.keys(found).length > 0) { actions.clear(); return; }
    const shown = new Set(list.value.map((item) => item.id));
    const out = await actions.act(() => recordWithheldItem(hold.id, { itemType, itemDate, basis }, shown), { done: t.saved, unconfirmed: t.unconfirmed, refused });
    if (out?.kind === "done") setDraft(EMPTY);
    // Released, or gone, since the holds were read: the choice above must say so.
    if (out?.kind === "refused" && (out.status === 404 || out.status === 409)) await onHoldChanged();
  };

  return (
    <div className={styles.items}>
      <ActionResult actions={actions} />
      {list.kind === "loading" ? <p role="status" className={styles.meta}>{t.loading}</p> : null}
      {list.kind === "ok" ? <Items items={list.value} /> : null}
      {list.kind === "signedOut" || list.kind === "denied" || list.kind === "unavailable" ? (
        <>
          <Notice tone="warn">{{ signedOut: retentionMessages.errors.unauthorized, denied: retentionMessages.errors.forbidden, unavailable: retentionMessages.errors.unavailable }[list.kind]}</Notice>
          {list.kind === "unavailable" ? <Button tone="secondary" busy={actions.refreshing} onClick={() => void actions.refresh()}>{t.retry}</Button> : null}
        </>
      ) : null}
      {hold.released ? <p className={styles.meta}>{t.closed}</p> : list.kind === "ok" ? (
        <>
          <h3>{t.formTitle}</h3>
          <form className={styles.form} aria-label={t.formTitle} onSubmit={(event) => void submit(event)} noValidate>
            <Select label={t.type} placeholder={t.placeholder} options={TYPES} value={draft.itemType} disabled={busy} error={problems.itemType} onChange={set("itemType")} />
            <TextField label={t.date} type="date" min={FIRST_DATE} max={todayZagreb()} value={draft.itemDate} disabled={busy} error={problems.itemDate} onChange={set("itemDate")} />
            <Select label={t.basis} placeholder={t.placeholder} options={BASES} value={draft.basis} disabled={busy} error={problems.basis} onChange={set("basis")} />
            <Button type="submit" busy={busy}>{t.save}</Button>
          </form>
        </>
      ) : null}
    </div>
  );
}

/** The withheld items of the chosen hold. A released hold stays in the choice: what was withheld is still on record. */
export function WithheldItems({ holds, onHoldChanged }: { holds: readonly HoldChoice[]; onHoldChanged: () => Promise<void> }) {
  const [chosen, setChosen] = useState("");
  const hold = holds.find((h) => h.id === chosen);
  return (
    <section className={styles.root} aria-label={t.title}>
      <h2>{t.title}</h2>
      <p className={styles.lead}>{t.lead}</p>
      {holds.length === 0 ? <p className={styles.meta}>{t.noHolds}</p> : (
        <div className={styles.pick}>
          <Select label={t.hold} placeholder={t.holdPlaceholder} value={hold === undefined ? "" : chosen} onChange={(event) => setChosen(event.currentTarget.value)}
            options={holds.map((h) => ({ value: h.id, label: (h.released ? t.holdReleased : t.holdOption)(h.caseReference, h.subject) }))} />
        </div>
      )}
      {hold === undefined ? null : <HoldItems key={hold.id} hold={hold} onHoldChanged={onHoldChanged} />}
    </section>
  );
}
