import { setSheetLayer, useSheetLayers } from "./replay-layers";
import { sheetLayerMessages as m } from "./sheet-layers.messages.hr";

export function SheetLayerToggles() {
  const shown = useSheetLayers();
  return <fieldset>
    <legend>{m.legend}</legend>
    {(["comments", "declaration"] as const).map(layer => <label key={layer}>
      <input type="checkbox" checked={!shown[layer]} onChange={event => setSheetLayer(layer, !event.target.checked)} />
      {m.hide[layer]}
    </label>)}
  </fieldset>;
}
