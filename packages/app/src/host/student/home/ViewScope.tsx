import { useState, useSyncExternalStore } from "react";
import { pagePerson, subscribePagePerson } from "../../../../../../src/client/page-person.ts";
import { layoutOf, readDefaults, resolveLayout, useDevice, writeDefaults, type Defaults, type Device } from "./display-preferences";
import type { Options } from "./task-options";
import s from "./ListPanel.module.css";

export type LastView = { who: string; device: Device; before: Defaults; after: Defaults; previous: Options };
type Props = {
  value: Options;
  change: (next: Options) => void;
  close: () => void;
  last: LastView | null;
  remember: (last: LastView | null) => void;
};

export function ViewScope(props: Props) {
  const who = useSyncExternalStore(subscribePagePerson, pagePerson, () => null);
  return <Scoped key={who ?? ""} who={who} {...props} />;
}
function Scoped({ who, value, change, close, last, remember }: Props & { who: string | null }) {
  const current = useDevice();
  const [origin] = useState(current);
  const [before] = useState(() => who ? readDefaults(who) : {});
  const [previous] = useState(value);
  const [choice, choose] = useState(who ? before[origin] ? "device" : "screen" : "temp");
  const [error, fail] = useState("");
  const target = choice === "global" && value.mode === "Kalendar" ? "screen" : choice;
  const canUndo = last && last.who === who && last.device === origin;
  function save(action: string, reset = false) {
    if (action === "temp" && !reset) { close(); return; }
    const next = { ...before };
    if (action === "undo" && canUndo) {
      if (!writeDefaults(last.who, last.after, last.before)) return fail("Prikaz je u međuvremenu izmijenjen ili spremanje nije dostupno.");
      remember(null);
      change({ ...value, ...layoutOf(last.previous) });
      close();
      return;
    }
    if (action === "inherit") { delete next.screen; delete next[origin]; }
    else if (action !== "temp") {
      const scope = action === "device" ? origin : action === "global" ? "global" : "screen";
      if (reset) delete next[scope];
      else next[scope] = scope === "global" ? { mode: value.mode } : layoutOf(value);
    }
    if (action !== "temp") {
      if (!who || !writeDefaults(who, before, next)) return fail("Spremanje nije dostupno ili se prikaz promijenio. Ponovno otvori postavke popisa.");
      remember({ who, device: origin, before, after: readDefaults(who), previous });
    }
    change({ ...value, size: "", tile: "", strip: "", ...resolveLayout(next, current) });
    close();
  }
  return <div className={s.scope} data-global={target === "global" || undefined}>
    <label>Gdje vrijedi prikaz?
      <select value={target} onChange={event => choose(event.target.value)}>
        <option value="temp">Do izlaska</option>
        <option disabled={!who} value="device">Ova vrsta uređaja</option>
        <option disabled={!who} value="screen">Moji zadaci</option>
        <option disabled={!who || value.mode === "Kalendar"} value="global">Svi studentski popisi</option>
      </select>
    </label>
    <p>{target === "temp" ? "Vrijedi do izlaska iz popisa."
      : target === "device" ? "Za Moje zadatke na ovoj vrsti uređaja (" + origin + ")."
      : target === "global" ? "Samo raspored. Nepodržani prikazi koriste Popis. Posebne postavke imaju prednost."
      : before[origin] ? "Na ovom uređaju ostaje iznimka. Ukloni je u „Vrati zadano“."
      : "Za Moje zadatke na svim širinama u ovom pregledniku."}</p>
    {origin !== current && <p role="status">Promijenila se širina. Odabir uređaja ostaje vezan uz {origin}.</p>}
    <details>
      <summary>Vrati zadano</summary>
      <button type="button" onClick={() => save("temp", true)}>Završi privremeni prikaz</button>
      {who && <>
        <button type="button" onClick={() => save("device", true)}>Ovaj uređaj</button>
        <button type="button" onClick={() => save("screen", true)}>Moji zadaci</button>
        <button type="button" onClick={() => save("inherit", true)}>Preuzmi zajednički prikaz</button>
        <button type="button" onClick={() => save("global", true)}>Svi studentski popisi</button>
      </>}
    </details>
    {canUndo && <button type="button" onClick={() => save("undo")}>Poništi posljednju promjenu prikaza</button>}
    <button type="button" onClick={() => save(target)}>{target === "temp" ? "Zadrži do izlaska" : "Postavi kao zadano"}</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
