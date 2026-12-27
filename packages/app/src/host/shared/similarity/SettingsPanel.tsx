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

export function SettingsPanel({ settings, result, categories, kinds, onChange, summaryRef }: {
  settings: Settings; result: (settings: Settings) => Result; categories: readonly Category[]; kinds: readonly SourceKind[];
  onChange: (settings: Settings) => void; summaryRef: React.Ref<HTMLElement>;
}) {
  const share = (other: Settings) => messages.share(result(other).percent);
  const box = <T extends string>(key: T, label: string, checked: boolean, other: Settings) =>
    <label key={key}><input type="checkbox" data-setting={key} checked={checked} onChange={() => onChange(other)} />
      <span>{label}<small>{checked ? t.without(share(other)) : t.with(share(other))}</small></span></label>;
  const select = (key: "minWords" | "minSource", all: readonly number[], option: (n: number) => string) =>
    <label className={styles.length}>{t[key]}
      <select data-setting={key} value={settings[key]} onChange={(event) => onChange({ ...settings, [key]: Number(event.target.value) })}>
        {all.map((n) => <option key={n} value={n}>{option(n)}</option>)}
      </select></label>;
  return <details className={styles.settings} data-similarity-settings="">
    <summary ref={summaryRef}>{t.title}</summary>
    <p className={styles.quiet}>{t.about}</p>
    <div className={styles.presets}>{(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((key) =>
      <button key={key} type="button" aria-pressed={sameSettings(settings, PRESETS[key])} onClick={() => onChange(PRESETS[key])}>
        {t.presets[key]} <span>{share(PRESETS[key])}</span></button>)}</div>
    <fieldset><legend>{t.counts}</legend>{CATEGORIES.filter((c) => categories.includes(c)).map((c) =>
      box(c, messages.categories[c].name, settings.categories.includes(c), { ...settings, categories: toggled(settings.categories, c) }))}</fieldset>
    {kinds.length > 1 && <fieldset><legend>{t.kindsTitle}</legend>{kinds.map((kind) =>
      box(kind, t.kinds[kind], !settings.without.includes(kind), { ...settings, without: toggled(settings.without, kind) }))}</fieldset>}
    <div className={styles.limits}>{select("minWords", MIN_WORDS, t.minWordsOption)}{select("minSource", MIN_SOURCE, t.minSourceOption)}</div>
  </details>;
}
