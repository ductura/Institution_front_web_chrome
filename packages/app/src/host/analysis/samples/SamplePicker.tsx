"use client";

import { Card } from "@ductura/ui";
import { useState } from "react";

import type { Dataset } from "../dataset/infer-kinds";
import { parseDataset } from "../dataset/parse-csv";
import { sampleMessages as t } from "./messages.hr";
import { SAMPLES } from "./samples";
import styles from "./SamplePicker.module.css";
import { Act, useStudentLook } from "../look";
import page from "../look.module.css";
import study from "../../student/study/study.module.css";

/**
 * "Učitaj primjer": loads one of the invented sets without a file. The text goes through the same reader as a chosen
 * file, so a sample is held to the same limits; nothing is sent anywhere. The parent gets the set through `onLoaded`.
 */
export function SamplePicker({ onLoaded }: { onLoaded: (dataset: Dataset, sampleId: string) => void }) {
  const [failed, setFailed] = useState(false);
  const student = useStudentLook();
  return (
    <section aria-labelledby="primjeri-naslov" className={student ? page.samples : undefined}>
      <h2 id="primjeri-naslov">{t.title}</h2>
      <p className={student ? study.fine : undefined}>{t.lead}</p>
      <ul className={student ? undefined : styles.list} role="list">
        {SAMPLES.map((sample) => {
          const parsed = parseDataset(sample.csv);
          const size = parsed.ok && t.rowsColumns.replace("{rows}", String(parsed.dataset.rows.length)).replace("{columns}", String(parsed.dataset.columns.length));
          const load = (
            <Act
              tone="secondary"
              aria-label={`${t.load}: ${sample.title}`}
              onClick={() => {
                const again = parseDataset(sample.csv);
                if (!again.ok) { setFailed(true); return; }
                setFailed(false);
                onLoaded(again.dataset, sample.id);
              }}
            >
              {t.load}
            </Act>
          );
          return student ? (
            <li key={sample.id} className={page.sample}>
              <span><strong>{sample.title}</strong><span className={study.fine}>{sample.description} {size}.</span></span>
              {load}
            </li>
          ) : (
            <li key={sample.id}>
              <Card title={sample.title}>
                <p>{sample.description}</p>
                {size && <p>{size}</p>}
                {load}
              </Card>
            </li>
          );
        })}
      </ul>
      {failed && <p role="alert">{t.failed}</p>}
    </section>
  );
}
