import { useState, useSyncExternalStore } from "react";
import { pagePerson, subscribePagePerson } from "../../../../../../src/client/page-person.ts";
import { layoutOf, readDefaults, resolveLayout, useDevice, writeDefaults, type Defaults, type Device } from "./display-preferences";
import type { Options } from "./task-options";
import { historyEnabled, setHistoryEnabled } from "./TaskSearch";
import s from "./ListPanel.module.css";

export type LastView = { who: string; device: Device; before: Defaults; after: Defaults; previous: Options };
type Props = {
  draft: boolean;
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
function Scoped({ who, draft, value, change, close, last, remember }: Props & { who: string | null }) {
  const current = useDevice();
  const [origin] = useState(current);
  const [before] = useState(() => who ? readDefaults(who) : {});
  const [previous] = useState(value);
  const [choice, choose] = useState(who ? before[origin] ? "device" : "screen" : "temp");
  const [history, setHistory] = useState<boolean | undefined>();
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
      if (!reset && (action === "screen" || action === "device") && history !== undefined && !setHistoryEnabled(who, history)) {
        const restored = writeDefaults(who, next, before);
        return fail(restored ? "Spremanje pretraga nije dostupno." : "Prikaz je spremljen, ali postavka pretraga nije promijenjena.");
      }
      remember({ who, device: origin, before, after: readDefaults(who), previous });
    }
    change({ ...value, size: "", tile: "", strip: "", layout: undefined, ratio: undefined, quick: undefined, paper: undefined, ...resolveLayout(next, current) });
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
      : "Za Moje zadatke na svim vrstama uređaja."}</p>
    {origin !== current && <p role="status">Promijenila se širina. Odabir uređaja ostaje vezan uz {origin}.</p>}
    <details hidden={target === "global"}>
      <summary>Dodatne postavke</summary>
      <label>Gumb Izgled<select value={value.quick ?? ""} onChange={e => change({ ...value, quick: (e.target.value || undefined) as Options["quick"] })}>
        <option value="">Automatski</option><option value="right">Desno</option>
        <option value="left">Lijevo</option><option value="off">Sakrij</option>
      </select></label>
      {!draft && ["Popis","Kompaktno","Podijeljeno"].includes(value.mode) &&
        <label className={s.wide}>Pregled dokumenta<select value={value.paper ?? ""} onChange={e => change({ ...value, paper: (e.target.value || undefined) as Options["paper"] })}>
          <option value="small">Mali</option><option value="">Srednji</option>
          <option value="large">Veliki</option><option value="off">Sakrij</option>
        </select></label>}
      {value.mode === "Podijeljeno" &&
        <label className={s.wide}>Širina popisa<select value={value.ratio ?? 46} onChange={event => change({ ...value, ratio: Number(event.target.value) })}>
          <option value="36">Uži</option><option value="46">Uravnotežen</option><option value="56">Širi</option>
          {value.ratio && ![36,46,56].includes(value.ratio) && <option value={value.ratio}>{value.ratio} %</option>}
        </select></label>}
      {who && target !== "temp" &&
        <label>Prethodne pretrage<select value={(history ?? historyEnabled(who)) ? "on" : "off"} onChange={e => setHistory(e.target.value === "on")}>
          <option value="off">Ne pamti</option><option value="on">Pamti zadnjih 5</option>
        </select></label>}
      <label>Razmak redaka<select value={value.size ?? ""} onChange={e => change({ ...value, size: e.target.value })}>
        <option value="Zbijeno">Zbijeno</option><option value="">Srednje</option><option value="Prostrano">Prostrano</option>
      </select></label>
    </details>
    <details>
      <summary>Vrati zadano</summary>
      <button type="button" onClick={() => save("temp", true)}>Završi privremeni prikaz<small>Vraća spremljeni prikaz.</small></button>
      {who && <>
        <button type="button" onClick={() => save("device", true)}>Ovaj uređaj<small>Uklanja iznimku za ovaj uređaj.</small></button>
        <button type="button" onClick={() => save("screen", true)}>Moji zadaci<small>Uklanja raspored spremljen za ovaj zaslon.</small></button>
        <button type="button" onClick={() => save("inherit", true)}>Preuzmi zajednički prikaz<small>Uklanja obje iznimke za Moje zadatke.</small></button>
        <button type="button" onClick={() => save("global", true)}>Svi studentski popisi<small>Vraća preporučeni raspored na svim popisima.</small></button>
      </>}
    </details>
    {canUndo && <button type="button" onClick={() => save("undo")}>Poništi posljednju promjenu prikaza</button>}
    <button type="button" onClick={() => save(target)}>{target === "temp" ? "Zadrži do izlaska" : "Postavi kao zadano"}</button>
    {error && <p role="alert">{error}</p>}
  </div>;
}
