"use client";

// ED-OGL-7: "Prilagodi panele", the sample's dialog (tools.js `myPanels` and `showPanelConfig`) in its own markup: two selects, a
// `#panelConfig.grid2` of "Lijevi panel" and "Desni panel", a `.settingLine` per panel (check, arrow up, arrow down), the note and the
// footer "Vrati početno" and "Spremi raspored". The choice is saved (panel-layouts.ts) and applied to the real side panels.
import { useState } from "react";

import { OglButton, OglCheck, OglField, OglFoot, OglIconButton, OglModal, OglNote, oglStyles } from "@/components/editor/ogl-modal/OglModal";
import { oglAlatiHr } from "./messages.hr";
import { PANEL_CATALOG } from "./panel-ids";
import { ALWAYS_ON, chooseSlot, loadPanels, movePanel, resetDevice, savePanels, setPanel, type Device, type PanelCatalog, type PanelsState, type Slot } from "./panel-layouts";

const t = oglAlatiHr.panels;

function names(side: "left" | "right"): Record<string, string> {
  return side === "left" ? t.leftNames : t.rightNames;
}

/** The full list of a side: the ones on first, in their order, then the rest in catalog order. */
export function sideRows(on: readonly string[], known: readonly string[]): { id: string; on: boolean }[] {
  return [...on.map((id) => ({ id, on: true })), ...known.filter((id) => !on.includes(id)).map((id) => ({ id, on: false }))];
}

export function PanelsDialog({ open, onClose, catalog = PANEL_CATALOG, onSaved }: { open: boolean; onClose: () => void; catalog?: PanelCatalog; onSaved?: () => void }) {
  return open ? <Body onClose={onClose} catalog={catalog} onSaved={onSaved} /> : null;
}

function Body({ onClose, catalog, onSaved }: { onClose: () => void; catalog: PanelCatalog; onSaved?: () => void }) {
  const [state, setState] = useState<PanelsState>(() => loadPanels(catalog));
  const [device, setDevice] = useState<Device>("desktop");
  const slot = state[device].active;
  const layout = state[device].slots[slot];
  const save = () => { savePanels(state); onSaved?.(); onClose(); };
  const column = (side: "left" | "right") => (
    <div>
      <h3>{side === "left" ? t.left : t.right}</h3>
      {sideRows(layout[side], catalog[side]).map(({ id, on }) => {
        const name = names(side)[id] ?? id;
        return (
          <div key={id} className={oglStyles.settingLine} data-key={id}>
            <OglCheck label={name} checked={on} disabled={id === ALWAYS_ON && side === "right"}
              onChange={() => setState((s) => setPanel(s, device, slot, side, id, !on, catalog))} />
            <OglIconButton tiny icon="ArrowUp" label={t.up(name)} disabled={!on} onClick={() => setState((s) => movePanel(s, device, slot, side, id, -1))} />
            <OglIconButton tiny icon="ArrowDown" label={t.down(name)} disabled={!on} onClick={() => setState((s) => movePanel(s, device, slot, side, id, 1))} />
          </div>
        );
      })}
    </div>
  );
  return (
    <OglModal title={t.title} wide onClose={onClose}>
      <OglField name={t.device}>
        <select value={device} onChange={(e) => setDevice(e.currentTarget.value === "mobile" ? "mobile" : "desktop")}>
          {(["desktop", "mobile"] as const).map((d) => <option key={d} value={d}>{t.devices[d]}</option>)}
        </select>
      </OglField>
      <OglField name={t.layout}>
        <select value={String(slot)} onChange={(e) => { const next = Number(e.currentTarget.value) as Slot; setState((s) => chooseSlot(s, device, next)); }}>
          {t.layouts.map((label, i) => <option key={label} value={String(i)}>{label}</option>)}
        </select>
      </OglField>
      <div className={`${oglStyles.grid2} ${oglStyles.panelConfig}`}>{column("left")}{column("right")}</div>
      <OglNote>{t.note}</OglNote>
      <OglFoot>
        <OglButton kind="quiet" onClick={() => setState((s) => resetDevice(s, device, catalog))}>{t.reset}</OglButton>
        <OglButton kind="primary" icon="Check" onClick={save}>{t.save}</OglButton>
      </OglFoot>
    </OglModal>
  );
}
