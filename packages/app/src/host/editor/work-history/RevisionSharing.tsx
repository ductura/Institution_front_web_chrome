"use client";

import { useEffect, useState } from "react";
import { createApi } from "../../../../../../src/client/api";
import { readRevisionShares, revokeRevisionShare, shareRevision } from "../../../../../../src/client/revision-shares";
import { sharingHr as t } from "./messages.hr";
import { oglStyles as o } from "../../../../../../src/components/editor/ogl-dialog/parts";

type Access = Awaited<ReturnType<typeof readRevisionShares>>;
const nameKey = (name: string) => name.normalize("NFC").trim().replace(/\s+/gu, " ").toLocaleLowerCase("hr");

export function RevisionSharing({ documentId, revision }: { documentId: string; revision: number }) {
  const [access, setAccess] = useState<Access>();
  const [teacherId, choose] = useState("");
  const [round, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    void readRevisionShares(createApi(), documentId).then(result => {
      if (current) setAccess(result);
    });
    return () => { current = false; };
  }, [documentId, round]);

  function reload() {
    choose("");
    setAccess(undefined);
    refresh(value => value + 1);
  }
  async function change(shareId?: string) {
    if (busy || (shareId === undefined && !selected)) return;
    setBusy(true);
    const result = shareId === undefined
      ? await shareRevision(createApi(), documentId, { teacherId, revision })
      : await revokeRevisionShare(createApi(), documentId, shareId);
    setBusy(false);
    if (result.kind === "shared" || result.kind === "revoked") reload();
    else setAccess(result);
  }

  if (!access) return null;
  if (access.kind !== "ready") return <p role="alert">{t.failed} <button type="button" className={o.soft} onClick={reload}>{t.retry}</button></p>;
  const { teachers, shares } = access;
  const people = new Map(teachers.map(person => [person.teacherId, person]));
  const nameCounts = new Map<string, number>();
  for (const { name } of teachers) {
    const key = nameKey(name);
    nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
  }
  const ambiguous = (name: string) => (nameCounts.get(nameKey(name)) ?? 0) > 1;
  const active = shares.filter(share => share.revision === revision);
  const shown = shares.filter(share => share.revision === revision || !people.has(share.teacherId));
  if (!teachers.length && !shown.length) return null;
  const available = teachers.filter(person => !active.some(share => share.teacherId === person.teacherId));
  const selected = available.find(person => person.teacherId === teacherId && !ambiguous(person.name));
  const hasAmbiguous = available.some(person => ambiguous(person.name));
  return (
    <section aria-label={t.title}>
      <h3>{t.title}</h3>
      {shown.map(share => {
        const person = people.get(share.teacherId);
        const name = person ? (ambiguous(person.name) ? t.identified(person.name, person.teacherId) : person.name) : t.former(share.teacherId);
        return <div key={share.shareId}>
          <p role="status">{person ? t.shared(share.revision, name) : t.noAccess(share.revision, name)}</p>
          <button type="button" className={o.soft} disabled={busy} onClick={() => void change(share.shareId)}>{t.revoke(name)}</button>
        </div>;
      })}
      {available.length > 0 && <>
        <p>{t.note(revision)}</p>
        {hasAmbiguous && <p role="status">{t.ambiguous}</p>}
        <label>{t.teacher}
          <select disabled={busy} value={teacherId} onChange={event => choose(event.target.value)}>
            <option value="">{t.choose}</option>
            {available.map(person => <option key={person.teacherId} value={person.teacherId} disabled={ambiguous(person.name)}>{person.name}</option>)}
          </select>
        </label>
        {selected && <button type="button" className={o.primary} disabled={busy} onClick={() => void change()}>{t.grant(revision, selected.name)}</button>}
      </>}
    </section>
  );
}
