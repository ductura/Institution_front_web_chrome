"use client";

/**
 * The sample's "Vlastite fraze" (tools.js `bank`): the writer's own phrases as entries, a field that takes the selected
 * text, and "Spremi", which leaves the window open with the new entry. Below them stand our ready-made groups (ED-94).
 * Own phrases are kept on this device, one list for all works, as in the sample.
 */
import { useRef, useState } from "react";

import { useLocalEditorIfAny } from "@/components/editor/LocalDocument";
import { OglButton, OglField, OglFoot, OglModal, oglStyles } from "@/components/editor/ogl-modal/OglModal";

import { useDeviceValue } from "../left/use-left";
import { OglGlyph, OglRow } from "../ogl-naredbe-b/OglRow";
import {
  DISCIPLINES, OWN_PHRASES, PHRASE_GROUPS, addOwnPhrase, languageTrapsFor, languageTrapsHr,
  ownPhraseFrom, parseOwnPhrases, phraseGroupsFor, phraseLanguage, phrasesHr as t, type PhraseLanguage,
} from "./phrases";
import { expansionKey, readExpansions, saveExpansions, validShortcut, type Expansion } from "./expansion";
import styles from "./Phrases.module.css";

const NONE: readonly string[] = [];

export function PhrasesDialog({ onPick, onClose, group = 0 }: {
  onPick: (phrase: string) => void; onClose: () => void;
  /** The group shown first. */
  group?: number;
}) {
  const editor = useLocalEditorIfAny();
  const scope = editor && !editor.isDestroyed && editor.isEditable ? expansionKey.getState(editor.state) : null;
  const [own, setOwn] = useDeviceValue<readonly string[]>(OWN_PHRASES.kind, OWN_PHRASES.scope, parseOwnPhrases, NONE);
  const [text, setText] = useState(() => {
    if (!editor || editor.isDestroyed) return "";
    const { from, to } = editor.state.selection;
    return ownPhraseFrom(editor.state.doc.textBetween(from, to, " ", " "));
  });
  const [error, setError] = useState<string | undefined>();
  const [at, setAt] = useState(() => (PHRASE_GROUPS[group] ? group : 0));
  const [language, setLanguage] = useState<PhraseLanguage>("hr");
  const [discipline, setDiscipline] = useState("");
  const groups = phraseGroupsFor(language, discipline);
  const traps = languageTrapsFor(language);
  const shown = groups[at] ?? groups[0]!;
  const store = () => {
    const next = addOwnPhrase(own, text);
    // After a refused write the phrase is already in the list of this visit, so the same text is written again.
    if (next === own && error === undefined) return;
    const kept = setOwn(next);
    setError(kept ? undefined : t.notKept);
    if (kept) setText("");
  };
  return (
    <OglModal title={t.title} onClose={onClose} closeLabel={t.close} error={error}>
      {own.map((phrase) => <OglRow key={phrase} icon="Pencil" title={phrase} data-own-phrase="" onClick={() => onPick(phrase)} />)}
      <OglField name={t.own}>
        <input value={text} onChange={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); store(); } }} />
      </OglField>
      {scope && <Replacements key={scope} scope={scope} />}
      <h3>{t.ready}</h3>
      <p className={styles.intro}>{t.intro}</p>
      <OglField name={t.language}>
        <select value={language} onChange={(e) => {
          const next = phraseLanguage(e.currentTarget.value);
          setLanguage(next);
          if (next === "hr" && at >= PHRASE_GROUPS.length) setAt(0);
        }}>
          {Object.entries(t.languages).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
      </OglField>
      {language !== "hr" && <OglField name={t.discipline}>
        <select value={discipline} onChange={(e) => {
          const next = e.currentTarget.value;
          setDiscipline(next);
          setAt(next ? PHRASE_GROUPS.length : 0);
        }}>
          <option value="">{t.general}</option>
          {DISCIPLINES.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </OglField>}
      <div role="group" aria-label={t.groups} className={`${oglStyles.flex} ${oglStyles.wrap}`}>
        {groups.map((g, i) => (
          <OglButton key={g.name} kind={i === at ? "primary" : "soft"} aria-pressed={i === at} onClick={() => setAt(i)}>{g.name}</OglButton>
        ))}
      </div>
      <ul className={styles.list} aria-label={shown.name}>
        {shown.phrases.map((p) => <li key={p}><button type="button" lang={language} className={styles.phrase} onClick={() => onPick(p)}>{p}</button></li>)}
      </ul>
      {traps.length > 0 && <details className={styles.replacements}>
        <summary>{languageTrapsHr.title}</summary>
        <ul>{traps.map(({ trap, advice }) => <li key={trap}><strong>{trap}</strong> {advice}</li>)}</ul>
      </details>}
      <OglFoot>
        <OglButton kind="quiet" onClick={onClose}>{t.close}</OglButton>
        <OglButton kind="primary" onClick={store}><OglGlyph name="Plus" />{t.save}</OglButton>
      </OglFoot>
    </OglModal>
  );
}

function Replacements({ scope }: { scope: string }) {
  const [rows, setRows] = useState(() => readExpansions(scope));
  const [editing, setEditing] = useState<string | null>(null);
  const [shortcut, setShortcut] = useState("");
  const [phrase, setPhrase] = useState("");
  const [error, setError] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const edit = (row?: Expansion) => {
    setEditing(row?.shortcut ?? null);
    setShortcut(row?.shortcut ?? "");
    setPhrase(row?.phrase ?? "");
    setError("");
    field.current?.focus();
  };
  // Another tab can edit this list while the dialog is open. Refresh the list but leave the fields intact.
  const current = () => {
    const latest = readExpansions(scope);
    if (latest.length === rows.length && latest.every((row, i) =>
      row.shortcut === rows[i]?.shortcut && row.phrase === rows[i]?.phrase)) return true;
    const original = rows.find((row) => row.shortcut === editing);
    if (original && !latest.some((row) => row.shortcut === editing && row.phrase === original.phrase)) setEditing(null);
    setRows(latest);
    setError(t.conflict);
    return false;
  };
  const save = (next: Expansion[]) => {
    if (!saveExpansions(scope, next)) { setError(t.notKept); return; }
    setRows(next);
    edit();
  };
  const submit = () => {
    if (!current()) return;
    const pair = { shortcut: shortcut.trim(), phrase: ownPhraseFrom(phrase) };
    if (!validShortcut(pair.shortcut) || !pair.phrase) { setError(t.invalid); return; }
    if (rows.some((r) => r.shortcut !== editing && r.shortcut === pair.shortcut)) { setError(t.duplicate); return; }
    save(editing ? rows.map((r) => r.shortcut === editing ? pair : r) : [...rows, pair]);
  };
  return <details className={styles.replacements}>
    <summary>{t.shortcuts}</summary>
    <p className={styles.intro}>{t.example}</p>
    {rows.map((row) => <div key={row.shortcut} className={styles.pair} data-expansion="">
      <span><b>{row.shortcut}</b> → {row.phrase}</span>
      <OglButton kind="quiet" aria-label={t.edit + " " + row.shortcut} onClick={() => edit(row)}>{t.edit}</OglButton>
      <OglButton kind="quiet" aria-label={t.remove + " " + row.shortcut} onClick={() => { if (current()) save(rows.filter((r) => r !== row)); }}>{t.remove}</OglButton>
    </div>)}
    <OglField name={t.shortcut}><input ref={field} value={shortcut} onChange={(e) => setShortcut(e.currentTarget.value)} /></OglField>
    <OglField name={t.replacement}><input value={phrase} onChange={(e) => setPhrase(e.currentTarget.value)}
      onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} /></OglField>
    {error && <p role="alert">{error}</p>}
    <OglButton kind="soft" onClick={submit}>{editing ? t.update : t.add}</OglButton>
    {editing && <OglButton kind="quiet" onClick={() => edit()}>{t.cancel}</OglButton>}
  </details>;
}
