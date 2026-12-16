"use client";

import { useEffect, useRef, useState } from "react";
import { createApi } from "@/client/api";
import s from "./rounds.module.css";

type Props = { documentId: string; submissionId: string; revision: number; attempt: number; teacher: boolean };
type State = "loading" | "pending" | "confirm" | "saving" | "stale" | "unknown" | "error" | { at: string };

export function Acceptance({ documentId, submissionId, revision, attempt, teacher }: Props) {
  const [state, setState] = useState<State>("loading");
  const lock = useRef(false);
  useEffect(() => {
    if (state !== "loading") return;
    let live = true;
    const api = createApi();
    void (async () => {
      try {
        const r = await api("work.submission-acceptance.get", { params: { documentId }, query: undefined, body: undefined });
        if (!live) return;
        if (!r.ok) return setState("error");
        if (r.body.submissionId !== submissionId || r.body.revision !== revision) return setState("stale");
        setState(r.body.acceptedAt ? { at: r.body.acceptedAt } : "pending");
      } catch { if (live) setState("error"); }
    })();
    return () => { live = false; };
  }, [state, documentId, submissionId, revision]);

  async function accept() {
    if (lock.current || !teacher || state !== "confirm") return;
    lock.current = true;
    setState("saving");
    try {
      const r = await createApi()("work.submission-acceptance.put", {
        params: { documentId }, query: undefined, body: { submissionId },
      });
      if (!r.ok) return setState(r.status === 409 ? "stale" : "unknown");
      setState(r.body.submissionId === submissionId && r.body.revision === revision && r.body.acceptedAt
        ? { at: r.body.acceptedAt } : "unknown");
    } catch { setState("unknown"); }
    finally { lock.current = false; }
  }

  return <section className={s.rounds} aria-label="Odluka o radu">
    <p><strong>Predaja {attempt} · V{revision}</strong></p>
    <p role="status">{typeof state === "object"
      ? <>Rad prihvaćen · <time dateTime={state.at}>{new Date(state.at).toLocaleString("hr-HR")}</time></>
      : ({
        loading: "Provjeravam odluku…", pending: "Rad čeka odluku nastavnika.",
        confirm: "Prihvaćaš cijeli rad u ovoj predaji. Ocjena i mentorova suglasnost ostaju zasebne.",
        saving: "Spremam odluku…", stale: "Predaja se promijenila. Ponovno otvori povijest predaja.",
        error: "Odluka za ovu predaju trenutačno nije dostupna.",
        unknown: "Spremanje nije potvrđeno. Provjeri stanje prije novog pokušaja.",
      })[state]}</p>
    {teacher && state === "pending" && <button type="button" onClick={() => setState("confirm")}>Prihvati cijeli rad</button>}
    {teacher && state === "confirm" && <div className={s.pair}>
      <button type="button" onClick={() => setState("pending")}>Odustani</button>
      <button type="button" onClick={() => void accept()}>Potvrdi prihvaćanje predaje {attempt}</button>
    </div>}
    {(state === "pending" || state === "error" || state === "unknown") &&
      <button type="button" onClick={() => setState("loading")}>Provjeri odluku</button>}
  </section>;
}
