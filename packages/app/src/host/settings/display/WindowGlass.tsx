"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export type Glass = { solid?: boolean; transparency?: number; blur?: number };
const valid = (n: unknown, max: number) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max ? n : undefined;
export const readGlass = (row: Glass): Glass => ({
  solid: row.solid === true, transparency: valid(row.transparency, 100), blur: valid(row.blur, 48),
});

export function useWindowGlass(value: Glass, light: boolean) {
  const { solid, transparency = light ? 12 : 18, blur = 22 } = value;
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.transparentWindow = String(!solid && transparency === 100);
    root.dataset.clearWindow = String(!solid && transparency > 42);
    root.dataset.windowGlass = solid ? "solid" : "glass";
    root.style.setProperty("--window-opacity", (100 - transparency) + "%");
    root.style.setProperty("--window-radius", blur + "px");
    return () => {
      delete root.dataset.transparentWindow;
      delete root.dataset.clearWindow;
      delete root.dataset.windowGlass;
      root.style.removeProperty("--window-opacity");
      root.style.removeProperty("--window-radius");
    };
  }, [solid, transparency, blur]);
}

export function WindowGlass({ value, light, change }: { value: Glass; light: boolean; change: (next: Glass) => void }) {
  const [preview, show] = useState(false);
  const { transparency = light ? 12 : 18, blur = 22 } = value;
  useEffect(() => {
    if (!preview) return;
    const dismiss = (e: KeyboardEvent) => { if (e.key === "Escape") show(false); };
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [preview]);
  return <div className="glassSettings">
    <button className="windowGlass" type="button" role="switch" aria-checked={!value.solid}
      onClick={() => { show(false); change({ solid: !value.solid }); }}>
      Stakleni prozori<span aria-hidden="true" />
    </button>
    {!value.solid && <>
      <label><span>Prozirnost <span aria-hidden="true">{transparency}%</span></span>
        <input type="range" min="0" max="100" value={transparency} aria-valuetext={transparency + " %"}
          onChange={e => change({ transparency:e.target.valueAsNumber })} />
      </label>
      <label><span>Zamućenje <span aria-hidden="true">{blur} px</span></span>
        <input type="range" min="0" max="48" value={blur} aria-valuetext={blur + " px"}
          onChange={e => change({ blur:e.target.valueAsNumber })} />
      </label>
      <div>
        <button type="button" aria-pressed={preview} onClick={() => show(!preview)}>{preview ? "Sakrij pregled" : "Prikaži dijalog"}</button>
        <button type="button" onClick={() => change({ transparency: light ? 12 : 18, blur: 22 })}>Vrati zadano</button>
      </div>
      {preview && createPortal(<div className="glassExample" aria-hidden="true">
        <strong>Pregled dijaloga</strong>
        <span>Prozirnost {transparency} %, zamućenje {blur} px</span>
      </div>, document.body)}
    </>}
  </div>;
}
