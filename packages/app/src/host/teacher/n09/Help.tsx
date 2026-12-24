import { SHORTCUTS, searchMessages as sm } from "./search.messages.hr";
import { ReplayDialog } from "./ReplayDialog";

/** "Pomoć i prečaci": the shortcuts of the player, in the rows of the prototype's dialogs. */
export function Help({ onClose }: { onClose: () => void }) {
  return (
    <ReplayDialog title={sm.helpTitle} onClose={onClose}>
      <dl>
        {SHORTCUTS.map((s) => (
          <div key={s.label} className="post">
            <dt>{s.label}</dt>
            <dd>{s.keys.map((k, i) => <span key={k}>{i > 0 && " "}<kbd>{k}</kbd></span>)}</dd>
          </div>
        ))}
      </dl>
      <p className="nema">{sm.helpButtonNote} {sm.helpNote}</p>
    </ReplayDialog>
  );
}