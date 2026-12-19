"use client";

import { FacultyExamTermForm } from "./FacultyExamTermForm";
import { ExamTermProposals } from "./ExamTermProposals";
import { MESSAGES_HR as terms } from "./model";
import { proposalMessages as proposals } from "./messages.hr";
import styles from "./terms.module.css";
import type { TermsCall } from "./model";

/** ADM-ROK-1: the exam-term proposals (confirm, reject) and the standing terms with the add form in a dialog. */
export default function ExamTermsPage({ call }: { call?: () => TermsCall }) {
  return (
    <>
      <section className={styles.section} aria-labelledby="exam-term-proposals">
        <div className={styles.sectionHead}><h2 id="exam-term-proposals">{proposals.title}</h2></div>
        <ExamTermProposals {...(call ? { call } : {})} />
      </section>
      <section className={styles.section} aria-labelledby="exam-term-list">
        <div className={styles.sectionHead}><h2 id="exam-term-list">{terms.title}</h2></div>
        <FacultyExamTermForm dialog {...(call ? { call } : {})} />
      </section>
    </>
  );
}
