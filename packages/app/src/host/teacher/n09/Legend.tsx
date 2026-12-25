import { kindClass, kindTitle, LOOK_KINDS } from "./kinds";
import { KindIcon } from "./KindIcon";
import { n09Messages as m } from "./messages.hr";
import { ReplayDialog } from "./ReplayDialog";

/** The letters a mark is shown on: a type specimen, not a word (hidden from assistive technology). */
const SAMPLE = "Abc";

/** "Što znače oznake": every kind with the icon and the colour it has in the list and on the track, then the marks of the paper. */
export function Legend({ onClose }: { onClose: () => void }) {
  return (
    <ReplayDialog id="rp-legend" title={m.popLegend} onClose={onClose}>
      <dl>
        {LOOK_KINDS.map((kind) => (
          <div key={kind} className="post">
            <dt>{kindTitle(kind)}<small>{m.legendKinds[kind]}</small></dt>
            <dd className={`ik ${kindClass(kind)}`}><KindIcon name={kind} /></dd>
          </div>
        ))}
        <div className="post"><dt>{m.popKeyPasted}<small>{m.popKeyPastedNote}</small></dt><dd aria-hidden="true" className="uzorak"><ins className="k-lijep">{SAMPLE}</ins></dd></div>
        <div className="post"><dt>{m.popKeyGone}<small>{m.popKeyGoneNote}</small></dt><dd aria-hidden="true" className="uzorak"><del>{SAMPLE}</del></dd></div>
        <div className="post"><dt>{m.popKeyNote}<small>{m.popKeyNoteNote}</small></dt><dd aria-hidden="true" className="uzorak">{SAMPLE}<sup>1</sup></dd></div>
      </dl>
      <p className="nema">{m.timing}</p>
    </ReplayDialog>
  );
}