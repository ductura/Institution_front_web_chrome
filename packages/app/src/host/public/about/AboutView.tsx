import { Card, LinkArrow, PageFrame } from "@ductura/ui";

import type { Messages } from "../../../../../../locales/hr.ts";

import { SHOTS, shotSrc } from "./demo-link";
import styles from "./about.module.css";

type Props = { t: Messages["landing"]; signInHref: string; demoUrl: string | null };

/**
 * DEMO-1: what the app is, whom it is for, how it looks (screenshots of
 * invented data) and, when the build has one, the way to the demo. Public,
 * outside the shell; it reads no session and no data.
 */
export function AboutView({ t, signInHref, demoUrl }: Props) {
  const d = t.demo;
  return (
    <main id="sadrzaj" tabIndex={-1} className={`page ${styles.about}`}>
      <PageFrame title={`${t.title} ${t.titleAccent}`} lede={t.intro}>
      <Card title={t.forWhomTitle} level={2}>
        <p>{t.forWhomLead}</p>
        <div className={styles.roles}>
          <div>
            <h3>{t.studentEyebrow}</h3>
            <p>{t.studentBody}</p>
            <ul>{Object.values(t.studentPoints).map((point) => <li key={point}>{point}</li>)}</ul>
          </div>
          <div>
            <h3>{t.teacherEyebrow}</h3>
            <p>{t.teacherBody}</p>
            <ul>{Object.values(t.teacherPoints).map((point) => <li key={point}>{point}</li>)}</ul>
          </div>
        </div>
      </Card>

      <Card title={d.screensTitle} level={2}>
        <p>{d.screensLead}</p>
        <ul className={styles.shots}>
          {SHOTS.map((shot) => (
            <li key={shot}>
              <figure>
                <img src={shotSrc(shot)} alt={d.shots[shot]} width={1280} height={800} loading="lazy" />
                <figcaption>{d.shots[shot]}</figcaption>
              </figure>
            </li>
          ))}
        </ul>
      </Card>

      {demoUrl !== null && (
        <Card title={d.tryTitle} level={2}>
          <p>{d.tryBody}</p>
          <p><a className={styles.button} href={demoUrl}>{d.tryButton}<LinkArrow /></a></p>
        </Card>
      )}

      <Card title={d.signInTitle} level={2}>
        <p>{t.aaiOnly}</p>
        <p><a href={signInHref}>{t.enter}<LinkArrow /></a></p>
      </Card>
      </PageFrame>
    </main>
  );
}
