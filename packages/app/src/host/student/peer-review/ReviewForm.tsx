"use client";

import { useState, type ReactNode } from "react";
import { RailArt, TextArea } from "@ductura/ui";
import { ReviewIcon } from "../overview/ReviewIcon";
import { peerReviewText } from "./messages.hr";
import { checkText, MAX_TEXT, passageOf, withPassage, type Draft, type TextError } from "./model";
import type { WorkView } from "./read";
import css from "./Writing.module.css";

const t = peerReviewText.work, m = peerReviewText.moderation;
const GENERAL = "general";
export type Field = { key: string; label: string; text: string; required: boolean };

export function fieldsOf(work: WorkView, draft: Draft): Field[] {
  return [...work.rubrics.map(r => ({ key: "r:" + r.key, label: r.label, text: draft.byRubric[r.key] ?? "", required: !!work.moderated })),
    { key: GENERAL, label: t.general, text: draft.general, required: false }];
}
export const writeField = (draft: Draft, key: string, text: string): Draft =>
  key === GENERAL ? { ...draft, general: text } : { ...draft, byRubric: { ...draft.byRubric, [key.slice(2)]: text } };

type Props = {
  fields: readonly Field[]; excerpts: readonly string[]; moderated: boolean; open: readonly string[]; setOpen: (keys: string[]) => void;
  change: (key: string, text: string) => void; errors: Readonly<Record<string, TextError>>;
  busy: boolean; stale: boolean; preview: boolean; setPreview: (on: boolean) => void; onSubmit: () => void;
  changed: boolean; onReset: () => void; notice: ReactNode;
};

/** One field open at a time, the paragraph it speaks of, and a reading of the whole before it is sent. */
export function ReviewForm({ fields, excerpts, moderated, open, setOpen, change, errors, busy, stale, preview, setPreview, onSubmit, changed, onReset, notice }: Props) {
  const [menu, setMenu] = useState(false);
  const [counts, setCounts] = useState(false);
  const [picking, setPicking] = useState("");
  const count = excerpts.length;
  const filled = (field: Field) => checkText(field.text).text !== null;
  const rubrics = fields.filter(f => f.key !== GENERAL);
  const done = rubrics.filter(filled).length;
  const all = open.length === fields.length;
  return <section className={css.edit} onKeyDown={e => { if (e.key === "Escape" && (menu || picking)) { e.stopPropagation(); setMenu(false); setPicking(""); } }}>
    <div className={css.bar}>
      <h2 id="recenzija-obrazac">{preview ? m.preview : t.formTitle}</h2>
      <div className={css.tools}><b>{done} / {rubrics.length}</b>
        {!preview && <button type="button" aria-label={t.options} aria-expanded={menu} onClick={() => setMenu(!menu)}>•••</button>}</div>
    </div>
    <progress aria-label={t.criteria} value={done} max={rubrics.length || 1} />
    {menu && !preview && <div className={css.menu} role="group" aria-label={t.options}>
      <button type="button" onClick={() => { setOpen(all ? [] : fields.map(f => f.key)); setMenu(false); }}><ReviewIcon name="expand" />{all ? t.closeAll : t.openAll}</button>
      <button type="button" onClick={() => { setCounts(!counts); setMenu(false); }}><ReviewIcon name="count" />{counts ? t.hideCount : t.showCount}</button>
      <button type="button" disabled={!changed || busy} aria-haspopup="dialog" onClick={() => { setMenu(false); onReset(); }}><ReviewIcon name="reset" />{t.reset}</button>
      <button type="button" onClick={() => setMenu(false)}><ReviewIcon name="close" />{t.close}</button>
    </div>}
    <form noValidate aria-labelledby="recenzija-obrazac" onSubmit={e => { e.preventDefault(); onSubmit(); }}>
      <div className={css.scroll}>
        {fields.map((field, i) => {
          const error = errors[field.key === GENERAL ? GENERAL : field.key.slice(2)];
          const mark = filled(field) ? <ReviewIcon name="check" className={css.ok} /> : <span className={css.dot} aria-hidden="true">•</span>;
          if (preview) return field.required || filled(field) ? <div className={css.field} key={field.key}>
            <div className={css.read}>{mark}<strong>{field.label}</strong><button type="button" aria-label={m.edit + ": " + field.label} onClick={() => { setPreview(false); setOpen([field.key]); }}>{m.edit}</button></div>
            <p className={css.whole}>{field.text}</p>
          </div> : null;
          const shown = open.includes(field.key);
          const tied = passageOf(field.text, count);
          const next = fields[i + 1];
          return <div className={css.field} key={field.key} data-error={error ? "" : undefined}>
            <button type="button" className={css.name} aria-expanded={shown} onClick={() => setOpen(shown ? open.filter(k => k !== field.key) : all ? [...open, field.key] : [field.key])}>
              {mark}{field.label}{counts && <small>{Array.from(field.text).length} / {MAX_TEXT}</small>}<ReviewIcon name="right" className={css.turn} />
            </button>
            {!shown && field.text.trim() && <p className={css.snippet}>{field.text}</p>}
            <div hidden={!shown}>
              {moderated && count > 0 && <div className={css.passage}>
                <button type="button" aria-expanded={picking === field.key} aria-label={m.passage.replace("{field}", field.label)} disabled={busy} onClick={() => setPicking(picking === field.key ? "" : field.key)}>
                  <RailArt name="link" /><span>{tied === null ? m.whole : m.paragraph.replace("{n}", String(tied))}</span><ReviewIcon name="right" className={css.turn} /></button>
                {picking === field.key && <div className={css.choices} role="group" aria-label={m.passage.replace("{field}", field.label)}>
                  {[null, ...excerpts.map((_, n) => n + 1)].map(n => <button type="button" key={n ?? 0} aria-pressed={tied === n} onClick={() => { change(field.key, withPassage(field.text, count, n)); setPicking(""); }}>
                    <span>{n === null ? m.whole : `${n}. ${excerpts[n - 1]}`}</span>{tied === n && <ReviewIcon name="check" />}</button>)}
                </div>}
              </div>}
              <TextArea className={css.area} label={field.label} busy={busy} maxLength={MAX_TEXT * 2} value={field.text}
                hint={(field.required ? t.required : t.optional).replace("{n}", String(Array.from(field.text).length))}
                {...(error ? { error: peerReviewText.errors[error] } : {})} onChange={e => change(field.key, e.target.value)} />
              {next && <button type="button" className={css.next} onClick={() => setOpen(all ? [...open] : [next.key])}>{t.next}<ReviewIcon name="next" /></button>}
            </div>
          </div>;
        })}
      </div>
      {preview && notice && <div className={css.notice}>{notice}</div>}
      <div className={css.bottom}>
        {preview && <button type="button" className={css.again} disabled={busy} onClick={() => setPreview(false)}>{m.edit}</button>}
        <button type="submit" className={css.primary} aria-busy={busy || undefined} disabled={busy || stale}>
          {busy ? t.sending : preview ? moderated ? m.submit : t.send : <>{m.preview}<ReviewIcon name="next" /></>}</button>
      </div>
    </form>
  </section>;
}
