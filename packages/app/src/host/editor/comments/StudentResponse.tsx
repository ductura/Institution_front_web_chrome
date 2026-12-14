import { Select } from "@ductura/ui";

import { topicKind } from "../../studio-discussion";
import styles from "./comments.module.css";
import { commentsHr as t } from "./messages.hr";
import { bodyText, type Comment, type Role } from "./model";

const questions = {
  standards: "Što iz ovog primjera možeš primijeniti u radu?",
  rubric: "Obrazloženje",
  method: "Osvrt na procjenu metodologije",
  understanding: "Što želim reći ovim odlomkom?",
};
const levels = ["Dopuniti", "Djelomično", "Ispunjeno"];
const plain = "Odgovor bez procjene";
const choices = [...levels, plain].map((label) => ({ label, value: label }));

type Topic = keyof typeof questions;
export type ResponseDraft = { text: string; level: string };

export function studentTopic(c: Comment, role: Role): Topic | null {
  return role === "student" && c.role === "teacher" && !c.general ? topicKind(c.text) : null;
}

export function initialResponse(text: string): ResponseDraft {
  // A quick reply asks for clarification or disagrees. It isn't a self-assessment.
  return { text, level: text ? plain : "" };
}

// Keep the rating out of the editable explanation. Changing it never rewrites the student's words.
export function studentBody(topic: Topic, { text, level }: ResponseDraft) {
  const assess = topic === "rubric" && level !== plain;
  if (assess && !levels.includes(level)) return { error: "Odaberi razinu samoprocjene ili odgovor bez procjene." };
  if (!text.trim()) return { error: assess ? "Obrazloži svoju procjenu." : "Upiši svoj odgovor." };
  const body = bodyText(assess ? `Samoprocjena: ${level}\n\n${text.trim()}` : text);
  if (body) return { body };
  return { error: assess ? "Skrati odgovor na najviše 2000 znakova, uključujući odabranu razinu." : "Skrati odgovor na najviše 2000 znakova." };
}

export function StudentResponse({ topic, value, busy, onChange, onSend, onCancel }: {
  topic: Topic;
  value: ResponseDraft;
  busy: boolean;
  onChange: (draft: ResponseDraft) => void;
  onSend: () => void;
  onCancel: () => void;
}) {
  const assess = topic === "rubric" && value.level !== plain;
  return (
    <div data-student-response={topic}>
      {topic === "rubric" && (
        <Select label="Samoprocjena" placeholder="Odaberi razinu" options={choices}
          value={value.level} disabled={busy} onChange={(e) => onChange({ ...value, level: e.target.value })} />
      )}
      <label className={styles.label}>{topic === "rubric" && !assess ? t.replyLabel : questions[topic]}
        <textarea className={styles.field} value={value.text} autoFocus readOnly={busy}
          placeholder={assess ? "Na čemu temeljiš ovu procjenu?" : undefined}
          onChange={(e) => onChange({ ...value, text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onSend(); }
            if (e.key === "Escape") onCancel();
          }} />
      </label>
      <p className={styles.muted}>Nakon slanja odgovor je vidljiv u komentarima rada.</p>
    </div>
  );
}
