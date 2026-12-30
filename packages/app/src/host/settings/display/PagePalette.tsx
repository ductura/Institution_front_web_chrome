"use client";
import { accentInk, accentVariations, swatchHex } from "./accent-variations";
import {PreviewRange} from "./PreviewRange";
import { useEffect, useState } from "react";

const originals = [
  ["original", "Ductura", "#55acff", "#0066ad"],
  ["silver", "Srebro", "#d4d7dc", "#454c59"],
  ["blue", "Safir", "#99c6ff", "#164780"],
  ["green", "Žad", "#82dbc0", "#00533f"],
  ["purple", "Ametist", "#c5afff", "#57318c"],
  ["rose", "Ruža", "#ffaec8", "#802147"],
  ["copper", "Bakar", "#ffb590", "#783110"],
  ["sky", "Led", "#88d9ee", "#004e61"],
  ["pearl","Biser","#f4efe5","#49433b"],
  ["stone","Kamen","#c4bcb0","#504940"],
  ["sand","Pijesak","#ebd5b5","#634720"],
  ["honey","Med","#ffcf6e","#644100"],
  ["saffron","Šafran","#ffb65c","#793800"],
  ["apricot","Marelica","#ffd0ad","#773c1e"],
  ["clay","Terakota","#f59f89","#822f25"],
  ["coral","Koralj","#ff9997","#88262c"],
  ["cherry","Višnja","#ffa2b0","#891535"],
  ["berry","Malina","#f395bc","#81134f"],
  ["orchid","Orhideja","#eeabf2","#702278"],
  ["plum","Šljiva","#d5a5dc","#62306e"],
  ["iris","Iris","#afaaf8","#4a3792"],
  ["indigo","Indigo","#a3b2ff","#323e95"],
  ["denim","Traper","#88aff3","#224f87"],
  ["ocean","Ocean","#72c5ed","#06537a"],
  ["lagoon","Laguna","#61d1ce","#005454"],
  ["mint","Menta","#9ce5c5","#075337"],
  ["sage","Kadulja","#bad1ad","#37512b"],
  ["leaf","List","#a7d790","#285321"],
  ["olive","Maslina","#c5ce8c","#48501d"],
  ["lime","Limeta","#d8e88d","#495408"],
] as const;
const families = ["Crvene","Narančaste","Zlatne","Limeta","Zelene","Menta","Tirkizne","Plave","Indigo","Ljubičaste","Orhideje","Ružičaste"];
type Swatch = readonly [string,string,string,string];
const collections: (readonly Swatch[])[] = [originals, ...families.map((name, family) =>
  Array.from({length:30}, (_, i): Swatch => {
    const hue = (family * 30 + (i % 6) * 5 + 348) % 360;
    const band = Math.floor(i / 6);
    const saturation = 42 + band * 14;
    return ["tone-" + family + "-" + i, name + " " + (i + 1),
      swatchHex(hue, saturation, 87 - band * 4), swatchHex(hue, saturation, 16 + band * 2)];
  }))];
const palettes = collections.flat();
const hex = (id:unknown): id is string => typeof id === "string" && /^#[0-9a-f]{6}$/i.test(id);
export type Palette = { id: string; tint: number };
export const defaultPalette: Palette = { id: "original", tint: 0 };

export function parsePalette(raw: unknown): Palette {
  if (!raw || typeof raw !== "object") return defaultPalette;
  const { id, tint } = raw as Partial<Palette>;
  if (!id || (!hex(id) && !palettes.some(row => row[0] === id))) return defaultPalette;
  return { id, tint: typeof tint === "number" && Number.isInteger(tint) && tint >= 0 && tint <= 100 ? tint : 0 };
}

export function selected(value: Palette): Swatch {
  if (hex(value.id)) return [value.id, value.id.toUpperCase(), value.id, value.id];
  return palettes.find(row => row[0] === value.id) ?? originals[0];
}

export function usePalette(value: Palette, light: boolean) {
  const color = selected(value)[light ? 3 : 2];
  const { id, tint } = value;
  useEffect(() => {
    if (id === "original" && !tint) return;
    const root = document.documentElement;
    root.dataset.pagePalette = id;
    root.style.setProperty("--page-accent", color);
    root.style.setProperty("--page-accent-ink", accentInk(color));
    root.style.setProperty("--page-tint", (tint * 0.12).toFixed(2) + "%");
    if (tint) root.dataset.pageTint = "true";
    return () => {
      delete root.dataset.pagePalette;
      delete root.dataset.pageTint;
      root.style.removeProperty("--page-accent");
      root.style.removeProperty("--page-accent-ink");
      root.style.removeProperty("--page-tint");
    };
  }, [id, tint, color]);
}

export function PagePalette({ value, light, change, previewTint, preview=()=>{} }: {
  previewTint:(tint:number)=>void;
  preview?:(id?:string)=>void;
  value: Palette; light: boolean; change: (next: Palette) => void;
}) {
  const index = light ? 3 : 2;
  const active = selected(value);
  const [draft,setDraft]=useState("");
  const input=draft.trim().replace(/^#/,"");
  const valid=/^[a-f0-9]{6}$/i.test(input);
  const [family, browse] = useState(() => Math.max(0, collections.findIndex(rows => rows.includes(active))));
  const { shades, harmonies, ratio, readable } = accentVariations(active[index], light);
  const option = (color: string) => ({
    onPointerEnter: (e: React.PointerEvent) => { if(e.pointerType === "mouse") preview(color); },
    onPointerLeave: () => preview(),
    onClick: () => { setDraft(""); change({ ...value, id: color }); }
  });
  const strip = (label: string, colors: string[]) => <div role="group" aria-label={label}>
    <small>{label}</small>
    <div className="accentStrip">{colors.map((color, i) =>
      <button key={i} type="button" aria-label={color.toUpperCase()} title={color.toUpperCase()} {...option(color)}>
        <span style={{backgroundColor:color}} />
      </button>)}</div>
  </div>;
  return <fieldset className="pagePalette">
    <legend>Boje i akcenti</legend>
    <div className="toneSample" aria-label="Primjer izgleda">
      <div><small>Aktivna paleta</small><strong style={{ color: ratio < 4.5 ? "inherit" : active[index] }}>{active[1]}</strong></div>
      <span style={{ backgroundColor: active[index], color: accentInk(active[index]) }}>Aa</span>
    </div>
    <details className="accentVariations">
      <summary>Nijanse i skladne boje</summary>
      {strip("Od tamne do svijetle", shades)}
      {strip("Skladni akcenti", harmonies)}
    </details>
    <label>Paleta
      <select value={family} onChange={event => browse(Number(event.target.value))}>
        {["Ductura", ...families].map((name,i) => <option key={name} value={i}>{name}</option>)}
      </select>
    </label>
    <div className="tones" role="group" aria-label="Paleta boja">
      {collections[family]!.map(row => <button key={row[0]} aria-label={row[1]} title={row[1]} type="button" aria-pressed={row === active}
        {...option(row[0])}>
        <span aria-hidden="true" style={{ backgroundColor: row[index], color: light ? "#fff" : "#161719" }}>
          {row === active ? "✓" : ""}
        </span>
      </button>)}
    </div>
    <label className="customAccent">Vlastiti akcent
      <input type="color" value={active[index]}
        onChange={event => { setDraft(""); change({ ...value, id:event.target.value }); }} />
    </label>
    <div className="hexRow">
      <label>HEX<input type="text" value={draft} placeholder={active[index].toUpperCase()} spellCheck={false} maxLength={7}
        onChange={e=>setDraft(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&valid){e.preventDefault();change({...value,id:"#"+input});setDraft("");}}}/></label>
      <button type="button" disabled={!valid} onPointerEnter={e=>{if(e.pointerType==="mouse"&&valid)preview("#"+input);}} onPointerLeave={()=>preview()}
        onClick={()=>{change({...value,id:"#"+input});setDraft("");}}>Primijeni</button>
    </div>
    <div className="accentContrast">
      <small>Kontrast na {light ? "bijeloj" : "grafitnoj"} podlozi {ratio.toFixed(2).replace(".", ",")} ∶ 1</small>
      {ratio < 4.5 && <button type="button" {...option(readable)}>
        <span style={{backgroundColor:readable}} />Poboljšaj kontrast
      </button>}
    </div>
    <label>Nijansa površina<PreviewRange min={0} max={100} value={value.tint} unit=" %" preview={previewTint} commit={tint=>change({...value,tint})}/></label>
    <small className="contrastNote">Pojačani kontrast ima prednost pred paletom.</small>
    <button className="restorePalette" type="button" onClick={() => { browse(0); setDraft(""); change(defaultPalette); }}>Vrati izvorne boje</button>
  </fieldset>;
}
