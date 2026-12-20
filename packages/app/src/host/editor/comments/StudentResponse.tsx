import { Button, Select } from "@ductura/ui";
import { useEffect, useState } from "react";

import { withEvidence } from "../../defence";
import { topicKind } from "../../studio-discussion";
import styles from "./comments.module.css";
import { commentsHr as t } from "./messages.hr";
import { bodyText, type Comment, type Place, type Role } from "./model";

const questions = {
  practice: "Sažmi svoj odgovor",
  whatIf: "Sažmi svoj odgovor",
  hints: "Odgovor na smjernice",
  readiness: "Osvrt na pripremu za pregled",
  standards: "Što iz ovog primjera možeš primijeniti u radu?",
  rubric: "Obrazloženje",
  method: "Osvrt na procjenu metodologije",
  understanding: "Što želim reći ovim odlomkom?",
};
const levels = ["Dopuniti", "Djelomično", "Ispunjeno"];
const plain = "Odgovor bez procjene";
const choices = [...levels, plain].map((label) => ({ label, value: label }));

type Topic = keyof typeof questions;
export const hintRequest = "Molim sljedeći trag.";
export type ExamplePosition = { paragraph: number; character: number };
export type ResponseDraft = {
  text: string;
  level: string;
  example?: { place: Place; position: ExamplePosition };
};

export function studentTopic(c: Comment, role: Role): Topic | null {
  return role === "student" && c.role === "teacher" && !c.general ? topicKind(c.text) : null;
}

export function initialResponse(text: string): ResponseDraft {
  // A quick reply asks for clarification or disagrees. It isn't a self-assessment.
  return { text, level: text ? plain : "" };
}

// Keep the rating out of the editable explanation. Changing it never rewrites the student's words.
export function studentBody(topic: Topic, { text, level, example }: ResponseDraft) {
  if (topic === "hints" && example) {
    if (!text.trim() || text.trim() === hintRequest) return { error: "Objasni kako si primijenio smjernicu u drugom odlomku." };
    const body = bodyText(withEvidence(example.place.quote, "", example.position) + text.trim());
    return body ? { body } : { error: "Skrati citat ili obrazloženje na ukupno 2000 znakova." };
  }
  const assess = topic === "rubric" && level !== plain;
  if (assess && !levels.includes(level)) return { error: "Odaberi razinu samoprocjene ili odgovor bez procjene." };
  if (!text.trim()) return { error: assess ? "Obrazloži svoju procjenu." : "Upiši svoj odgovor." };
  const body = bodyText(assess ? `Samoprocjena: ${level}\n\n${text.trim()}` : text);
  if (body) return { body };
  return { error: assess ? "Skrati odgovor na najviše 2000 znakova, uključujući odabranu razinu." : "Skrati odgovor na najviše 2000 znakova." };
}

const rehearsalDuration = 90_000;
const remaining = (deadline: number) => Math.min(rehearsalDuration, Math.max(0, deadline - Date.now()));

// Local to the open reply. Timing never travels with the answer.
function RehearsalTimer() {
  const [left, setLeft] = useState(rehearsalDuration);
  const [deadline, setDeadline] = useState<number | null>(null);
  useEffect(() => {
    if (deadline === null) return;
    const interval = window.setInterval(() => {
      const ms = remaining(deadline);
      setLeft(ms);
      if (ms === 0) setDeadline(null);
    }, 250);
    return () => window.clearInterval(interval);
  }, [deadline]);

  function toggle() {
    if (deadline !== null) {
      setLeft(remaining(deadline));
      setDeadline(null);
    } else {
      const ms = left || rehearsalDuration;
      setLeft(ms);
      setDeadline(Date.now() + ms);
    }
  }

  const seconds = Math.ceil(left / 1000);
  return (
    <>
      <div className={styles.rehearsal}>
        <svg viewBox="0 0 52 52" aria-hidden="true">
          <circle cx="26" cy="26" r="22" />
          <circle cx="26" cy="26" r="22" pathLength="100" strokeDasharray="100" strokeDashoffset={100 * (1 - left / rehearsalDuration)} />
        </svg>
        <span role="timer" aria-label="Preostalo vrijeme za probu">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</span>
        <Button size="dense" tone="secondary" onClick={toggle}>
          {deadline !== null ? "Pauza" : left && left < rehearsalDuration ? "Nastavi" : "Pokreni probu"}
        </Button>
        <Button size="dense" tone="quiet" onClick={() => { setDeadline(null); setLeft(rehearsalDuration); }}>Ispočetka</Button>
      </div>
      <p className={styles.muted} role="status">{left === 0
        ? "Isteklo je vrijeme za probu. Odgovor možeš dovršiti bez ograničenja."
        : "Usmena vježba je dobrovoljna. Vrijeme se ne sprema."}</p>
    </>
  );
}

export function StudentResponse({ topic, value, busy, onChange, onSend, onCancel, onExample, waitingForHint }: {
  onExample?: () => void;
  waitingForHint?: boolean;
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
      {(topic === "practice" || topic === "whatIf") && (
        <>
          <p className={styles.ptitle}>{topic === "whatIf" ? "Odgovor na potpitanje" : "Odgovor na pitanje"}</p>
          <RehearsalTimer />
        </>
      )}
      {topic === "hints" && (
        <>
          <div className={styles.actions}>
            <Button tone="secondary" size="dense" disabled={busy || waitingForHint || !!value.text.trim() || !!value.example}
              onClick={() => onChange({ ...value, text: hintRequest })}>Zatraži sljedeći trag</Button>
            {onExample && <Button tone="secondary" size="dense" disabled={busy || value.text.trim() === hintRequest}
              onClick={onExample}>Dodaj označeni primjer iz rada</Button>}
          </div>
          {value.example ? (
            <div>
              <p className={styles.muted}>Primjer iz odlomka {value.example.position.paragraph}</p>
              <p className={styles.quote}>„{value.example.place.quote.trim()}”</p>
              <Button tone="quiet" size="dense" disabled={busy}
                onClick={() => onChange({ text: value.text, level: value.level })}>Ukloni primjer</Button>
            </div>
          ) : <p className={styles.muted}>{waitingForHint ? "Zatražio si trag. Pričekaj odgovor nastavnika." :
            "Zatraži trag ili označi primjer u drugom odlomku pa objasni što si primijenio."}</p>}
        </>
      )}
      {topic === "rubric" && (
        <Select label="Samoprocjena" placeholder="Odaberi razinu" options={choices}
          value={value.level} disabled={busy} onChange={(e) => onChange({ ...value, level: e.target.value })} />
      )}
      <label className={styles.label}>{topic === "rubric" && !assess ? t.replyLabel : questions[topic]}
        <textarea className={styles.field} value={value.text} autoFocus readOnly={busy}
          placeholder={assess ? "Na čemu temeljiš ovu procjenu?" : topic === "practice" || topic === "whatIf"
            ? "Objasni svojim riječima i navedi uporište u radu." : undefined}
          onChange={(e) => onChange({ ...value, text: e.target.value })}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); onSend(); }
            if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onCancel(); }
          }} />
      </label>
      <p className={styles.muted}>Nakon slanja odgovor je vidljiv u komentarima rada.</p>
    </div>
  );
}
