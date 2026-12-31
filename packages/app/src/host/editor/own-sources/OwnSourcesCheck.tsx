"use client";

// ED-POB-168: "Usporedba s Vašim izvorima" under Provjere. The student adds the sources; the card shows the same text
// without quotation marks in both places and the numbers no added source has. It is advice: nothing is changed or sent.
import { useEffect, useRef, useState, useSyncExternalStore, type ChangeEvent, type ReactNode } from "react";
import type { Node as PmNode } from "@tiptap/pm/model";
import { useLocalSignedOutIfAny, type useLocalEditor } from "@/components/editor/LocalDocument";
import { OglButton, OglIconButton, oglStyles } from "@/components/editor/ogl-modal/OglModal";
import { Empty, Note, QuietButton } from "@/components/editor/panels/parts";
import panel from "@/components/editor/panels/Panels.module.css";
import { MAX_SOURCES, SHOWN_CLAIMS } from "../../lekta/izvori/model";
import { ownSourcesHr as t } from "./messages.hr";
import { ACCEPT } from "./read-source";
import { ownSourcesOf, type OwnSources, type Outcome } from "./store";
import { findNow, type Range } from "./work-text";
import s from "./OwnSources.module.css";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;
type Done = Extract<Outcome, { kind: "done" }>;
type Props = {
  editor: Editor;
  /** The document as the panel read it last, to say when the comparison is older than the text. */
  doc: PmNode;
  onShow: (range: Range) => void;
  /** Replaced in tests. */
  store?: OwnSources;
};

const cut = (text: string, max = 160) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
/** The sentence part around a number, so that the student knows which one it is. */
const around = (text: string, from: number, to: number) =>
  `${from > 40 ? "…" : ""}${text.slice(Math.max(0, from - 40), to + 40).replace(/\s+/gu, " ").trim()}${to + 40 < text.length ? "…" : ""}`;

export default function OwnSourcesCheck({ editor, doc, onShow, store = ownSourcesOf(editor) }: Props) {
  const state = useSyncExternalStore(store.subscribe, store.get, store.get);
  const signedOut = useLocalSignedOutIfAny();
  const picker = useRef<HTMLInputElement>(null);
  const [gone, setGone] = useState<Outcome | null>(null);
  useEffect(() => { if (signedOut) store.clear(); }, [signedOut, store]);
  const { sources, outcome } = state;
  const done = outcome?.kind === "done" ? outcome : null;

  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (files.length) void store.add(files);
  };
  const show = (block: number, from: number, to: number) => {
    const at = done?.texts[block];
    const range = at && !editor.isDestroyed ? findNow(editor.state.doc, at.pos, from, at.text.slice(from, to)) : null;
    setGone(range ? null : done);
    if (range) onShow(range);
  };

  return <section aria-label={t.title} data-own-sources="">
    <h3>{t.title}</h3>
    <Note>{t.intro}</Note>
    {/* The browser names its own file button in its own language, so ours opens it. */}
    <input ref={picker} type="file" hidden tabIndex={-1} multiple accept={ACCEPT} aria-label={t.add} onChange={pick} />
    {sources.length > 0 && <ul className={s.sources} aria-label={t.list}>
      {sources.map((source) => <li key={source.key}>
        <span><b>{source.name}</b>{source.pages !== null &&
          <small>{source.read < source.pages ? t.partial(source.read, source.pages) : t.pages(source.pages)}</small>}</span>
        <OglIconButton icon="X" tiny label={t.remove(source.name)} disabled={state.comparing} onClick={() => store.remove(source.key)} />
      </li>)}
    </ul>}
    <div className={oglStyles.flex}>
      <OglButton kind={sources.length > 0 ? "soft" : "primary"} icon="FileText" disabled={signedOut || state.comparing} onClick={() => picker.current?.click()}>{t.add}</OglButton>
      {sources.length > 0 && !state.comparing &&
        <OglButton kind="primary" icon="Search" disabled={state.reading !== null} onClick={() => { void store.compare(editor.state.doc); }}>{t.run}</OglButton>}
      {state.comparing && <OglButton kind="quiet" onClick={() => store.stop()}>{t.stop}</OglButton>}
    </div>
    {sources.length === 0 && <p className={panel.note}>{t.accepted(MAX_SOURCES)}</p>}
    {state.failures.map((f, i) => <p key={i} role="alert">{t.failure[f.reason](f.name)}</p>)}
    <div role="status" className={s.state}>
      {state.reading !== null && <p>{t.reading(state.reading)}</p>}
      {state.comparing && <p>{t.running}</p>}
      {outcome && outcome.kind !== "done" && <p>{t.outcome[outcome.kind]}</p>}
      {done && <p>{t.compared(done.sources.map((x) => x.name).join(", "))}</p>}
      {done && done.doc !== doc && <p>{t.changed}</p>}
      {done && gone === done && <p>{t.gone}</p>}
    </div>
    {done && <Results done={done} onShow={show} />}
  </section>;
}

function Results({ done, onShow }: { done: Done; onShow: (block: number, from: number, to: number) => void }) {
  return <>
    <Group title={t.same(done.matches.length)} none={done.paragraphs > 0 ? t.sameNone : t.sameUnchecked} scope={t.sameScope} hint={t.sameHint} all={done.matches.length}>
      {done.matches.slice(0, SHOWN_CLAIMS).map((m) => {
        const text = done.texts[m.block]!.text.slice(m.from, m.to);
        const source = done.sources[m.source]!;
        return <Found key={`${m.block}:${m.from}`} title={cut(text)} onShow={() => onShow(m.block, m.from, m.to)}>
          <small>{t.place[source.unit](source.name, m.part)}</small>
          <small className={s.excerpt}>…{m.before}<mark>{cut(m.text)}</mark>{m.after}…</small>
        </Found>;
      })}
    </Group>
    <Group title={t.numbers(done.numbers.length)} none={done.checked > 0 ? t.numbersNone : t.numbersUnchecked} scope={t.numbersScope} hint={t.numbersHint} all={done.numbers.length}>
      {done.numbers.slice(0, SHOWN_CLAIMS).map((n) => <Found key={`${n.block}:${n.from}`} title={n.raw} onShow={() => onShow(n.block, n.from, n.to)}>
        <small className={s.excerpt}>{around(done.texts[n.block]!.text, n.from, n.to)}</small>
      </Found>)}
    </Group>
  </>;
}

function Group({ title, none, scope, hint, all, children }: { title: string; none: string; scope: string; hint: string; all: number; children: ReactNode }) {
  return <>
    <h4 className={s.group}>{title}</h4>
    {all === 0 ? <Empty>{none}</Empty> : <>
      <p className={panel.note}>{hint}</p>
      <div role="list">{children}</div>
      {all > SHOWN_CLAIMS && <p className={panel.note}>{t.more(SHOWN_CLAIMS, all)}</p>}
    </>}
    <p className={panel.note}>{scope}</p>
  </>;
}

function Found({ title, onShow, children }: { title: string; onShow: () => void; children: ReactNode }) {
  return <div role="listitem" className={panel.entry}>
    <span>
      <b>{title}</b>
      {children}
      <span><QuietButton trailing="ChevronRight" aria-label={t.showNamed(cut(title, 60))} onClick={onShow}>{t.show}</QuietButton></span>
    </span>
  </div>;
}
