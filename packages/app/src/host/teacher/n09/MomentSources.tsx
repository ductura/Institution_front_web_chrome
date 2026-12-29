import type { ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { isEvidenceMinuteV2 } from "@/domain/forensics/evidence-segment-v2";
import { layerLabel } from "./LayerFilter";
import { hasLayer, layers } from "./replay-layers";
import css from "./Explore.module.css";

/** A displayed change can span segments. Only the leading step’s
 * segment is named by change.segment. */
export function MomentSources({ change, mask }: { change: ReplayPlayerChange; mask: number }) {
  const labels = layers.filter(layer => hasLayer(mask, layer)).map(layer => layerLabel[layer]);
  const receipt = change.arrival && isEvidenceMinuteV2(change.arrival.received);
  return <details className={css.more} data-moment-sources="">
    <summary>Izvori uz promjenu {change.index}</summary>
    <p>Slojevi zapisa za ovu promjenu: {labels.join(", ")}.</p>
    {receipt ? <>
      <p>Potkrepa primitka: poslužitelj je zabilježio primitak odsječka {change.segment + 1} koji sadrži prvi korak ove prikazane promjene.</p>
      <p>Vrijeme primitka odnosi se na cijeli odsječak. Iz njega se ne može utvrditi vrijeme nastanka pojedine promjene, autorstvo ni namjera.</p>
    </> : <p>Podatak o primitku odsječka s prvim korakom nije dostupan.</p>}
    <p>Više slojeva može opisivati isti događaj. Ti opisi sami po sebi ne potvrđuju sadržaj neovisno jedan o drugome.</p>
  </details>;
}
