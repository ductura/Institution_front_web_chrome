"use client";

// ED-OGL-7: "Prilagodi panele" (sample tools.js `myPanels`): the device and the layout, then what each side shows and in which
// order. It records the choice (panel-layouts.ts); applying it to the live panels is ED-OGL-5. "Rad" is always on.
import { useState } from "react";
import { Button, Checkbox, Dialog, Select } from "@ductura/ui";

import styles from "../dialogs-b/DialogsB.module.css";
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
  const [state, setState] = useState<PanelsState>(() => loadPanels(catalog));
  const [device, setDevice] = useState<Device>("desktop");
  const slot = state[device].active;
  const layout = state[device].slots[slot];
  const save = () => { savePanels(state); onSaved?.(); onClose(); };
  const column = (side: "left" | "right") => (
    <div>
      <h3 className={styles.fieldTitle}>{side === "left" ? t.left : t.right}</h3>
      <ul className={styles.list}>
        {sideRows(layout[side], catalog[side]).map(({ id, on }) => {
          const name = names(side)[id] ?? id;
          return (
            <li key={id}>
              <Checkbox label={name} checked={on} disabled={id === ALWAYS_ON && side === "right"}
                onChange={() => setState((s) => setPanel(s, device, slot, side, id, !on, catalog))} />
              {on && (
                <>
                  <Button tone="quiet" aria-label={t.up(name)} onClick={() => setState((s) => movePanel(s, device, slot, side, id, -1))}>{"↑"}</Button>
                  <Button tone="quiet" aria-label={t.down(name)} onClick={() => setState((s) => movePanel(s, device, slot, side, id, 1))}>{"↓"}</Button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
  return (
    <Dialog open={open} sheet wide title={t.title} onClose={onClose}
      actions={<>
        <Button tone="quiet" onClick={() => setState((s) => resetDevice(s, device, catalog))}>{t.reset}</Button>
        <Button tone="primary" onClick={save}>{t.save}</Button>
      </>}>
      <div className={styles.pair}>
        <Select label={t.device} value={device} options={(["desktop", "mobile"] as const).map((d) => ({ value: d, label: t.devices[d] }))}
          onChange={(e) => setDevice(e.currentTarget.value === "mobile" ? "mobile" : "desktop")} />
        <Select label={t.layout} value={String(slot)} options={t.layouts.map((label, i) => ({ value: String(i), label }))}
          onChange={(e) => setState((s) => chooseSlot(s, device, Number(e.currentTarget.value) as Slot))} />
      </div>
      <div className={styles.pair}>{column("left")}{column("right")}</div>
      <p className={styles.note}>{t.note}</p>
    </Dialog>
  );
}
