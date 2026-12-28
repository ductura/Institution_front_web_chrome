"use client";

import { PageFrame, SearchField } from "@ductura/ui";
import { useState } from "react";
import { appHref } from "@/components/index";
import { useHost } from "../../context";
import { Report, day, rows, text, word } from "../../institution/reports/Report";
import styles from "../operator-page.module.css";

const state = {
  requested: "Zahtjev zaprimljen", running: "Priprema paketa", ready: "Spremno za predaju",
  handed_over: "Predano", failed: "Priprema nije uspjela",
};

export default function ExitsPage() {
  const { base, role } = useHost();
  const [query, search] = useState("");
  return <section className={`page ${styles.frame}`} data-role={role ?? undefined}>
    <PageFrame title="Izlazak ustanove" lede="Pregled pisanih zahtjeva i stanja predaje podataka. Najnoviji zahtjevi prikazani su prvi.">
      <a href={appHref(base, "/operater/ustanove")}>Ustanove</a>
      <Report title="Zahtjevi" operation="ops.institution-exits.get">{data => {
        const exits = rows(data.exits);
        if (!exits.length) return <p>Nema zahtjeva za izlazak.</p>;
        const matches = exits.filter(x => [x.writtenRequestRef, x.recipientLabel, x.institutionId, word(x.state, state)]
          .some(v => text(v).toLocaleLowerCase("hr").includes(query.trim().toLocaleLowerCase("hr"))));
        return <>
          <SearchField fill value={query} onChange={search} label="Broj zahtjeva, primatelj, oznaka ustanove ili stanje" resultCount={matches.length} />
          {data.truncated === true && <p role="status">Pretražujete samo posljednjih {exits.length} zahtjeva.</p>}
          {matches.length === 0 && <p role="status">Nema rezultata za ovaj upit.</p>}
          <ul>{matches.map(exit => <li key={text(exit.exitId)}>
            <strong>{text(exit.writtenRequestRef)}, {word(exit.state, state)}</strong>
            <span>{text(exit.recipientLabel)} — {day(exit.requestedAt)}</span>
            <details>
              <summary>Podaci o zahtjevu {text(exit.writtenRequestRef)}</summary>
              <p>Oznaka ustanove: {text(exit.institutionId)}</p>
              {exit.startedAt !== null && <p>Početak pripreme: {day(exit.startedAt)}</p>}
              {exit.finishedAt !== null && <p>Završetak pripreme: {day(exit.finishedAt)}</p>}
              {exit.failureCode !== null && <p>{word(exit.failureCode, {
                read_failed: "Čitanje nije uspjelo.", storage_failed: "Spremanje nije uspjelo.", manifest_invalid: "Popis sadržaja nije ispravan.",
              })}</p>}
              {exit.manifestSha256 !== null && <p>SHA-256 popisa sadržaja: <code>{text(exit.manifestSha256)}</code></p>}
            </details>
          </li>)}</ul>
        </>;
      }}</Report>
    </PageFrame>
  </section>;
}
