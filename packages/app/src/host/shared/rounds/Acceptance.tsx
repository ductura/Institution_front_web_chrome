"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createApi } from "@/client/api";
import { useRegion } from "../../settings/region/use-region";
import s from "./acceptance.module.css";

type Props = { documentId: string; submissionId: string; revision: number; attempt: number; teacher: boolean };
type State = "loading" | "pending" | "confirm" | "saving" | "stale" | "unknown" | "error" | { at: string };

export function Acceptance({ documentId, submissionId, revision, attempt, teacher }: Props) {
  const [state, setState] = useState<State>("loading");
  const region = useRegion("hr");
  const lock = useRef(false);
  const description = useId();
  const choice = useRef<HTMLButtonElement>(null);
  const returning = useRef(false);
  useEffect(() => {
    if (state === "confirm" || returning.current) choice.current?.focus();
    returning.current = false;
  }, [state]);

  function cancel() {
    returning.current = true;
    setState("pending");
  }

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

  const review = teacher && state === "confirm";
  const refresh = state === "pending" || state === "error" || state === "unknown";
  return <section className={s.decision} aria-label="Odluka o radu" data-state={typeof state === "object" ? "accepted" : state}>
    <div className={s.heading}>
      <strong>Odluka o radu</strong>
      <span>Predaja {attempt} · V{revision}</span>
    </div>
    <p className={s.message} id={description} role="status" aria-atomic="true">{typeof state === "object"
      ? <>Rad prihvaćen · <time dateTime={state.at}>{region.dateTime(state.at)}</time></>
      : ({
        loading: "Provjeravam odluku…", pending: "Rad čeka odluku nastavnika.",
        confirm: "Prihvaćaš cijeli rad u ovoj predaji. Ocjena i mentorova suglasnost ostaju zasebne.",
        saving: "Spremam odluku…", stale: "Predaja se promijenila. Ponovno otvori povijest predaja.",
        error: "Odluka za ovu predaju trenutačno nije dostupna.",
        unknown: "Spremanje nije potvrđeno. Provjeri stanje prije novog pokušaja.",
      })[state]}</p>
    {(review || refresh) && <div className={s.actions} onKeyDown={(event) => {
      if (review && event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        cancel();
      }
    }}>
      {teacher && state === "pending" && <button type="button" ref={choice} className={s.primary}
        onClick={() => setState("confirm")}>Prihvati cijeli rad</button>}
      {review && <>
        <button type="button" ref={choice} onClick={cancel}>Odustani</button>
        <button type="button" className={s.primary} aria-describedby={description}
          onClick={() => void accept()}>Potvrdi prihvaćanje predaje {attempt}</button>
      </>}
      {refresh && <button type="button" onClick={() => setState("loading")}>Provjeri odluku</button>}
    </div>}
  </section>;
}
