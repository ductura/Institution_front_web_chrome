"use client";
import { Button, Dialog } from "@ductura/ui";
import { useState } from "react";
import { readExtra, writeExtra } from "@/client/extra-reads";

export function publication(value: unknown, id: string): boolean {
  const row = value as { id?: string; publishedOn?: unknown };
  if (!row || row.id !== id || !(row.publishedOn === null ||
    (typeof row.publishedOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(row.publishedOn)))) throw new Error("publication");
  return row.publishedOn !== null;
}

export function Results({id, count, title}: {id:string; count:number; title:string}) {
  const [published, set] = useState<boolean | null>(null);
  const [pending, busy] = useState(false);
  const [open, confirm] = useState(false);
  const [failed, fail] = useState(false);
  async function check(change: boolean) {
    if (pending || (change && (published === null || (!published && count < 5)))) return;
    busy(true);
    fail(false);
    try {
      const result = change
        ? await writeExtra(published ? "teacher.questionnaire-results.delete" : "teacher.questionnaire-results.post", {id})
        : await readExtra("teacher.questionnaire-results.get", {id});
      const next = publication(result, id);
      if (change && next === published) throw new Error("unconfirmed");
      set(next);
    } catch { set(null); fail(true); }
    finally { busy(false); confirm(false); }
  }
  const action = published ? "Povuci rezultate" : "Objavi rezultate";
  return <div>
    {failed && <p role="alert">Stanje objave nije potvrđeno. Provjerite ponovno.</p>}
    {published === null ? <Button type="button" size="small" tone="secondary" busy={pending} onClick={() => void check(false)}>Provjeri objavu rezultata</Button> :
      <>
        <p role="status">{published ? "Rezultati su objavljeni." : "Rezultati nisu objavljeni."}</p>
        {!published && count < 5 ? <p>Za objavu treba najmanje pet ispunjenih upitnika.</p> :
          <Button type="button" size="small" tone="secondary" onClick={() => confirm(true)}>{action}</Button>}
      </>}
    {open && <Dialog open title={action} onClose={() => confirm(false)} dismissible={!pending}
      actions={<><Button tone="quiet" disabled={pending} onClick={() => confirm(false)}>Odustani</Button>
        <Button busy={pending} onClick={() => void check(true)}>{action}</Button></>}>
      <strong>{title}</strong>
      <p>{published ? "Studenti više neće vidjeti rezultate ovog upitnika." :
        "Studenti kojima je upitnik namijenjen moći će vidjeti zbirne rezultate."}</p>
    </Dialog>}
  </div>;
}
