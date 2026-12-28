"use client";

import { PageFrame } from "@ductura/ui";
import { appHref } from "@/components/index";
import { useHost } from "../../context";
import { Report, day, record, rows, text, word } from "./Report";

export default function AiRules() {
  const { base, role } = useHost();
  return <section className="page" data-role={role ?? undefined}>
    <PageFrame title="Pravila umjetne inteligencije" lede="Pregled dopuštene upotrebe umjetne inteligencije i pravila pojedinih sastavnica." align="start">
      <a href={appHref(base, "/ustanova/postavke-fakulteta")}>Postavke fakulteta</a>
      <Report title="Važeće razine" operation="institution.ai-levels.get">{data => {
        const levels = rows(data.levels).filter(level => level.retiredAt === null);
        return levels.length === 0 ? <p>Nema važećih razina.</p> : <ul>{levels.map(level =>
          <li key={text(level.key)}>
            <strong>{text(level.nameHr)}</strong>
            <p>{text(level.descriptionHr)}</p>
            {level.declarationRequired === true && <p>Obvezna je izjava o upotrebi.</p>}
            {level.template === true && <p>Zadani predložak</p>}
          </li>)}</ul>;
      }}</Report>
      <Report title="Pravila po sastavnicama" operation="institution.admin-ai-records.get">{data => {
        const units = rows(data.units);
        return units.length === 0 ? <p>Nema evidentiranih sastavnica.</p> : units.map(unit => {
          const policy = unit.record === null ? null : record(unit.record);
          return <details key={text(unit.unitId)}>
            <summary>{text(unit.name)} — {policy ? "objavljeno " + day(policy.publishedAt) : "nema objave"}</summary>
            {policy && <>
              <p>Verzija {text(policy.version)}. Provjereno {day(policy.checkedAt)}</p>
              <ul>{rows(policy.items).map((item, index) => <li key={index}>
                <strong>{word(item.force, { required: "Obvezno", recommended: "Preporuka" })}, {word(item.applies, {
                  all: "Sve", course: "Kolegij", assessment: "Provjera znanja", thesis: "Završni i diplomski radovi",
                })}</strong>
                {item.heading && typeof item.heading === "string" ? <span>{item.heading}</span> : null}
                <p>{text(item.text)}</p>
                <span>{text(item.place)}</span>
              </li>)}</ul>
              <p>Dokumenti</p>
              <ul>{rows(policy.documents).map((doc, index) => <li key={index}>{text(doc.name)}{doc.dated ? " — " + text(doc.dated) : ""}</li>)}</ul>
            </>}
          </details>;
        });
      }}</Report>
    </PageFrame>
  </section>;
}
