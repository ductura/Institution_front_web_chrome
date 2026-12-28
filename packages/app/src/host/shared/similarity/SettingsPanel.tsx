"use client";

// PODUDARNOST: the settings of the report (settings.ts). Every choice says the share it gives before it is taken.
import { similarityMessages as messages } from "./messages.hr";
import { CATEGORIES, type Category } from "./model";
import { DEFAULT, MIN_SOURCE, MIN_WORDS, PRESETS, sameSettings, toggled, type Result, type Settings, type SourceKind } from "./settings";
import styles from "./similarity.module.css";

const t = messages.settings;

/** What differs from the default, in the sentences that stand beside the share and on paper. */
export function changes(settings: Settings): string {
  const name = (category: Category) => messages.categories[category].name.toLowerCase();
  const added = settings.categories.filter((c) => !DEFAULT.categories.includes(c)).map(name);
  const removed = [...DEFAULT.categories.filter((c) => !settings.categories.includes(c)).map(name), ...settings.without.map((kind) => t.kinds[kind].toLowerCase())];
  return [added.length > 0 && t.added(added.join(", ")), removed.length > 0 && t.removed(removed.join(", ")),
    settings.minWords !== DEFAULT.minWords && t.changedMinWords(settings.minWords),
    settings.minSource !== DEFAULT.minSource && t.changedMinSource(settings.minSource)].filter(Boolean).join(" ");
}

/** The choices themselves. With a report every one says the share it gives before it is taken; on an assignment there is none. */
export function SettingsFields({ settings, share, presets, categories, kinds, disabled = false, onChange }: {
  settings: Settings; share: ((settings: Settings) => string) | null; presets: readonly (readonly [name: string, settings: Settings])[];
  categories: readonly Category[]; kinds: readonly SourceKind[]; disabled?: boolean; onChange: (settings: Settings) => void;
}) {
  const box = <T extends string>(key: T, label: string, checked: boolean, other: Settings) =>
    <label key={key}><input type="checkbox" data-setting={key} checked={checked} disabled={disabled} onChange={() => onChange(other)} />
      <span>{label}{share !== null && <small>{checked ? t.without(share(other)) : t.with(share(other))}</small>}</span></label>;
  const select = (key: "minWords" | "minSource", all: readonly number[], option: (n: number) => string) =>
    <label className={styles.length}>{t[key]}
      <select data-setting={key} value={settings[key]} disabled={disabled} onChange={(event) => onChange({ ...settings, [key]: Number(event.target.value) })}>
        {all.map((n) => <option key={n} value={n}>{option(n)}</option>)}
      </select></label>;
  return <>
    <div className={styles.presets}>{presets.map(([name, preset]) =>
      <button key={name} type="button" disabled={disabled} aria-pressed={sameSettings(settings, preset)} onClick={() => onChange(preset)}>
        {name}{share !== null && <> <span>{share(preset)}</span></>}</button>)}</div>
    <fieldset><legend>{t.counts}</legend>{CATEGORIES.filter((c) => categories.includes(c)).map((c) =>
      box(c, messages.categories[c].name, settings.categories.includes(c), { ...settings, categories: toggled(settings.categories, c) }))}</fieldset>
    {kinds.length > 1 && <fieldset><legend>{t.kindsTitle}</legend>{kinds.map((kind) =>
      box(kind, t.kinds[kind], !settings.without.includes(kind), { ...settings, without: toggled(settings.without, kind) }))}</fieldset>}
    <div className={styles.limits}>{select("minWords", MIN_WORDS, t.minWordsOption)}{select("minSource", MIN_SOURCE, t.minSourceOption)}</div>
  </>;
}

export const presetList = Object.entries(PRESETS).map(([key, preset]) => [t.presets[key as keyof typeof PRESETS], preset] as const);

export function SettingsPanel({ settings, base, result, categories, kinds, onChange, summaryRef }: {
  settings: Settings; /** What the teacher set for the assignment, or the default. */ base: Settings;
  result: (settings: Settings) => Result; categories: readonly Category[]; kinds: readonly SourceKind[];
  onChange: (settings: Settings) => void; summaryRef: React.Ref<HTMLElement>;
}) {
  const presets = sameSettings(base, DEFAULT) ? presetList : [[t.presets.assignment, base] as const, ...presetList.filter(([, preset]) => !sameSettings(preset, base))];
  return <details className={styles.settings} data-similarity-settings="">
    <summary ref={summaryRef}>{t.title}</summary>
    <p className={styles.quiet}>{t.about}</p>
    <SettingsFields settings={settings} share={(other) => messages.share(result(other).percent)} presets={presets} categories={categories} kinds={kinds} onChange={onChange} />
  </details>;
}

/** What the teacher set, said to everyone who reads the check: before it, before submission and beside the share. */
export function AssignmentNote({ settings }: { settings: Settings }) {
  return sameSettings(settings, DEFAULT) ? null
    : <p className={styles.note} data-similarity-assignment=""><strong>{t.assignment}</strong> {changes(settings)}</p>;
}
