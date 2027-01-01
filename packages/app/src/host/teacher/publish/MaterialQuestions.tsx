import styles from "./material-questions.module.css";
import { materialQuestionsHr as text } from "./messages.hr";

/** OC-273: questions for the teacher before publishing. Advice only: nothing is answered, checked or stored. */
export function MaterialQuestions() {
  return (
    <section className={styles.box} aria-labelledby="mq-h">
      <h3 id="mq-h">{text.title}</h3>
      <p className="note">{text.lead}</p>
      <ul className={styles.list}>
        {text.questions.map((question) => <li key={question}>{question}</li>)}
      </ul>
    </section>
  );
}
