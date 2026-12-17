import { useEffect, useRef, useState } from "react";
import { createApi } from "@/client/api";
import { COMMENT_MAX, setConsent } from "../../thesis/forms/actions";
import { parseConsent, type Consent } from "../../thesis/forms/read";
import { formsHr } from "../../thesis/forms/messages.hr";
import s from "./plan.module.css";

async function read(documentId: string) {
  try {
    const result = await createApi()("work.mentor-consent.get", { params: { documentId }, query: undefined, body: undefined });
    if (!result.ok) return result.status === 404 ? "absent" as const : null;
    return parseConsent(result.body);
  } catch { return null; }
}

// The plan records decisions on individual items. Only the mentor's separate consent
// operation can change the consent for a thesis, which is not tied to a revision.
export function PlanOutcome({ documentId, teacher }: { documentId: string; teacher: boolean }) {
  const [value, setValue] = useState<Consent | "absent" | null>();
  const [note, setNote] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  useEffect(() => {
    let live = true;
    void read(documentId).then(next => { if (live) setValue(next); });
    return () => { live = false; };
  }, [documentId]);
  async function check(give: boolean) {
    if (lock.current || (!value && give) || value === "absent") return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (give && value && value.state !== "given" && confirm && teacher) {
        const outcome = await setConsent(createApi(), documentId, "mentor", value.state, true, note);
        if (outcome === "saved") setNote("");
        else setMessage(outcome === "unknown" ? "Nema potvrde spremanja. Provjeri stanje suglasnosti." :
          outcome === "unchanged" ? formsHr.consentUnchanged : formsHr[outcome]);
      }
      setConfirm(false);
      setValue(await read(documentId));
    } finally { lock.current = false; setBusy(false); }
  }
  return <section className={s.outcome} aria-label="Ishod dorade">
    <strong>Sve su stavke plana prihvaćene.</strong>
    <p>Prihvaćanje stavki ne znači da je prihvaćen cijeli rad.</p>
    {value === undefined && <p role="status">Provjeravam suglasnost…</p>}
    {value !== "absent" && value !== undefined && <>
      <div role="status">
        <b>{value ? formsHr.consentStates[value.state] : "Stanje suglasnosti nije dostupno."}</b>
        {value?.comment && <p>{value.comment}</p>}
        {message && <p>{message}</p>}
      </div>
      {teacher && value && value.state !== "given" && (confirm ? <>
        <p>Suglasnost vrijedi za predaju cijelog rada. Student vidi odluku i komentar.</p>
        <label>Komentar mentora (neobavezno)
          <textarea maxLength={COMMENT_MAX} value={note} disabled={busy} onChange={e => setNote(e.target.value)} />
        </label>
        <div className={s.actions}>
          <button type="button" data-bare="" disabled={busy} onClick={() => setConfirm(false)}>Odustani</button>
          <button type="button" data-bare="" disabled={busy} onClick={() => void check(true)}>Potvrdi suglasnost</button>
        </div>
      </> : <button type="button" data-bare="" disabled={busy} onClick={() => setConfirm(true)}>Daj suglasnost za predaju rada</button>)}
      {!confirm && <button type="button" data-bare="" disabled={busy} onClick={() => void check(false)}>Osvježi suglasnost</button>}
    </>}
  </section>;
}
